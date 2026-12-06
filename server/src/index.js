require('dotenv').config();
require('express-async-errors');
const express=require('express'); const helmet=require('helmet'); const cors=require('cors'); const rateLimit=require('express-rate-limit'); const bcrypt=require('bcryptjs'); const jwt=require('jsonwebtoken'); const crypto=require('node:crypto'); const {z}=require('zod'); const {pool}=require('./db'); const {permissionTarget,hasModulePermission}=require('./authorization');
const app=express(); const PORT=Number(process.env.PORT||4000); const JWT_SECRET=process.env.JWT_SECRET;
if(!JWT_SECRET||JWT_SECRET.length<32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres aleatorios.');
app.disable('x-powered-by'); app.use(helmet()); app.use(cors({origin:(process.env.CORS_ORIGIN||'').split(',').map(x=>x.trim()).filter(Boolean),credentials:true})); app.use(express.json({limit:'1mb'}));
app.use('/api/auth',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false}));
const sensitiveActionLimiter=rateLimit({windowMs:60*60*1000,limit:10,standardHeaders:true,legacyHeaders:false});
const adminRoles = ['owner', 'admin'];
const writeRoles = ['owner', 'admin', 'employee', 'instructor'];
app.get('/api/health',async(_req,res)=>{try{await pool.query('SELECT 1');res.json({ok:true,service:'GYM MANAGEMENT API',database:'connected'});}catch{res.status(503).json({ok:false,database:'unavailable'});}});
const tokenFor=u=>jwt.sign({sub:u.id,gymId:u.gym_id,role:u.role,studentId:u.student_id||null},JWT_SECRET,{expiresIn:'8h',issuer:'softechma-gym-management',audience:'gym-management-client'});
async function auth(req,res,next){try{const h=req.headers.authorization||'';const token=h.startsWith('Bearer ')?h.slice(7):'';const p=jwt.verify(token,JWT_SECRET,{issuer:'softechma-gym-management',audience:'gym-management-client'});const q=await pool.query('SELECT u.id,u.gym_id,u.username,u.full_name,u.role,u.permissions,u.active,u.student_id,g.status AS gym_status,l.status AS license_status,l.expires_at FROM users u JOIN gyms g ON g.id=u.gym_id JOIN licenses l ON l.gym_id=g.id WHERE u.id=$1',[p.sub]);if(!q.rowCount||!q.rows[0].active||q.rows[0].gym_status!=='active'||q.rows[0].license_status!=='active'||(q.rows[0].expires_at&&new Date(q.rows[0].expires_at)<new Date()))return res.status(403).json({error:'Cuenta o licencia no habilitada.'});req.user=q.rows[0];
const module=permissionTarget(req);
if(module){
  const action=['GET','HEAD','OPTIONS'].includes(req.method)?'read':'write';
  if(!hasModulePermission(req.user,module,action))return res.status(403).json({error:`No tenés permiso de ${action==='read'?'consulta':'modificación'} para el módulo ${module}.`});
}
next();}catch{return res.status(401).json({error:'Sesión inválida o vencida.'});}}
function requireRole(...roles){return (req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'No tenés permisos para esta operación.'});}
app.post('/api/auth/login',async(req,res)=>{try{const body=z.object({gymSlug:z.string().min(2).max(80),username:z.string().min(1).max(120),password:z.string().min(1).max(200)}).parse(req.body);const q=await pool.query(`SELECT u.*,g.status gym_status,l.status license_status,l.expires_at FROM users u JOIN gyms g ON g.id=u.gym_id JOIN licenses l ON l.gym_id=g.id WHERE g.slug=$1 AND lower(u.username)=lower($2)`,[body.gymSlug,body.username]);const u=q.rows[0];if(!u||!u.active||u.gym_status!=='active'||u.license_status!=='active'||(u.expires_at&&new Date(u.expires_at)<new Date())||!(await bcrypt.compare(body.password,u.password_hash)))return res.status(401).json({error:'Credenciales o licencia inválidas.'});await pool.query('UPDATE users SET last_login_at=now() WHERE id=$1',[u.id]);res.json({token:tokenFor(u),user:{id:u.id,username:u.username,name:u.full_name,role:u.role,permissions:u.permissions},gym:{id:u.gym_id,slug:body.gymSlug}});}catch(e){res.status(400).json({error:e.issues?.[0]?.message||'Solicitud inválida.'});}});
app.post('/api/bootstrap',sensitiveActionLimiter,async(req,res)=>{const secret=req.headers['x-bootstrap-secret'];if(!process.env.BOOTSTRAP_SECRET||secret!==process.env.BOOTSTRAP_SECRET)return res.status(403).json({error:'No autorizado.'});const schema=z.object({gymName:z.string().min(2).max(120),slug:z.string().regex(/^[a-z0-9-]{2,60}$/),username:z.string().min(3).max(60),password:z.string().min(12).max(200),licenseKey:z.string().min(16).max(160),currency:z.string().length(3).default('ARS')});try{const b=schema.parse(req.body);const licenseHash=crypto.createHash('sha256').update(b.licenseKey).digest('hex');const exists=await pool.query('SELECT id FROM licenses WHERE license_hash=$1',[licenseHash]);if(exists.rowCount)return res.status(409).json({error:'La licencia ya está activada.'});const c=await pool.connect();try{await c.query('BEGIN');const g=(await c.query('INSERT INTO gyms(name,slug,currency) VALUES($1,$2,$3) RETURNING id',[b.gymName,b.slug,b.currency])).rows[0];const u=(await c.query('INSERT INTO users(gym_id,username,full_name,password_hash,role,permissions) VALUES($1,$2,$3,$4,\'owner\',$5) RETURNING id',[g.id,b.username,'Administrador',await bcrypt.hash(b.password,12),JSON.stringify(['*'])])).rows[0];await c.query('INSERT INTO licenses(gym_id,license_hash,activated_at) VALUES($1,$2,now())',[g.id,licenseHash]);await c.query('COMMIT');res.status(201).json({gymId:g.id,ownerId:u.id,message:'Instalación inicial creada.'});}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}catch(e){res.status(400).json({error:e.issues?.[0]?.message||'No se pudo inicializar la instalación.'});}});
app.get('/api/users',auth,requireRole('owner','admin'),async(req,res)=>{
  const q=await pool.query(`SELECT u.id,u.username,u.email,u.full_name,u.role,u.permissions,u.student_id,u.active,u.last_login_at,u.created_at,s.full_name AS student_name
    FROM users u LEFT JOIN students s ON s.gym_id=u.gym_id AND s.id=u.student_id
    WHERE u.gym_id=$1 ORDER BY u.created_at DESC LIMIT 500`,[req.user.gym_id]);
  res.json({items:q.rows});
});
app.post('/api/users',auth,requireRole('owner','admin'),async(req,res)=>{
  const schema=z.object({username:z.string().trim().min(3).max(60),email:z.string().email().max(160).optional().nullable(),fullName:z.string().trim().min(2).max(120),password:z.string().min(12).max(200),role:z.enum(['admin','employee','instructor','student']),permissions:z.array(z.string().max(80)).max(80).default([]),studentId:uuid.nullable().optional()}).strict();
  const b=schema.parse(req.body);
  if(b.role==='student'&&!b.studentId)return res.status(400).json({error:'La cuenta de alumno requiere vincular un alumno.'});
  if(b.role!=='student'&&b.studentId)return res.status(400).json({error:'Solo las cuentas de alumno pueden vincular un alumno.'});
  const c=await pool.connect();
  try{
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[req.user.gym_id]);
    const lic=await c.query("SELECT max_users,status FROM licenses WHERE gym_id=$1 FOR UPDATE",[req.user.gym_id]);
    if(!lic.rowCount||lic.rows[0].status!=='active'){await c.query('ROLLBACK');return res.status(403).json({error:'La licencia no está activa.'});}
    const count=await c.query('SELECT COUNT(*)::int n FROM users WHERE gym_id=$1 AND active=true',[req.user.gym_id]);
    if(count.rows[0].n>=lic.rows[0].max_users){await c.query('ROLLBACK');return res.status(409).json({error:`La licencia alcanzó su límite de ${lic.rows[0].max_users} usuarios activos.`});}
    if(b.studentId){const st=await c.query('SELECT id,portal_user_id FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL',[req.user.gym_id,b.studentId]);if(!st.rowCount||st.rows[0].portal_user_id){await c.query('ROLLBACK');return res.status(409).json({error:'El alumno no existe o ya tiene una cuenta vinculada.'});}}
    const q=await c.query(`INSERT INTO users(gym_id,username,email,full_name,password_hash,role,permissions,student_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,username,email,full_name,role,permissions,student_id,active,created_at`,
      [req.user.gym_id,b.username,b.email||null,b.fullName,await bcrypt.hash(b.password,12),b.role,JSON.stringify(b.permissions),b.studentId||null]);
    if(b.studentId)await c.query('UPDATE students SET portal_user_id=$3,updated_at=now() WHERE gym_id=$1 AND id=$2',[req.user.gym_id,b.studentId,q.rows[0].id]);
    await audit(c,req,'CREATE','user',q.rows[0].id,{role:b.role});
    await c.query('COMMIT');res.status(201).json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:'El nombre de usuario o correo ya existe en este gimnasio.'});throw e;}finally{c.release();}
});
app.patch('/api/users/:id',auth,requireRole('owner','admin'),async(req,res)=>{
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const b=z.object({fullName:z.string().trim().min(2).max(120).optional(),email:z.string().email().max(160).nullable().optional(),permissions:z.array(z.string().max(80)).max(80).optional(),active:z.boolean().optional(),password:z.string().min(12).max(200).optional()}).strict().parse(req.body);
  if(!Object.keys(b).length)return res.status(400).json({error:'No hay cambios para guardar.'});
  if(req.params.id===req.user.id&&b.active===false)return res.status(409).json({error:'No podés desactivar ni quitar tus propios permisos administrativos.'});
  const sets=[],vals=[];for(const [k,v] of Object.entries(b)){const col={fullName:'full_name',email:'email',role:'role',permissions:'permissions',active:'active',password:'password_hash'}[k];vals.push(k==='password'?await bcrypt.hash(v,12):k==='permissions'?JSON.stringify(v):v);sets.push(`${col}=$${vals.length}${k==='permissions'?'::jsonb':''}`);}
  const c=await pool.connect();try{await c.query('BEGIN');
    const current=await c.query('SELECT id,role,active,student_id FROM users WHERE gym_id=$1 AND id=$2 FOR UPDATE',[req.user.gym_id,req.params.id]);
    if(!current.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Usuario no encontrado.'});}
    if(current.rows[0].role==='owner'&&req.params.id!==req.user.id){await c.query('ROLLBACK');return res.status(403).json({error:'La cuenta propietaria no puede modificarse desde este panel.'});}
    if(b.active===true&&!current.rows[0].active){await c.query('SELECT pg_advisory_xact_lock(hashtext($1))',[req.user.gym_id]);const lic=await c.query('SELECT max_users FROM licenses WHERE gym_id=$1 AND status=\'active\' FOR UPDATE',[req.user.gym_id]);const n=await c.query('SELECT COUNT(*)::int n FROM users WHERE gym_id=$1 AND active=true',[req.user.gym_id]);if(!lic.rowCount||n.rows[0].n>=lic.rows[0].max_users){await c.query('ROLLBACK');return res.status(409).json({error:'No hay cupos de usuarios activos disponibles en esta licencia.'});}}
    const q=await c.query(`UPDATE users SET ${sets.join(',')},updated_at=now() WHERE gym_id=$${vals.length+1} AND id=$${vals.length+2} RETURNING id,username,email,full_name,role,permissions,student_id,active,last_login_at,created_at`,[...vals,req.user.gym_id,req.params.id]);
    await audit(c,req,'UPDATE','user',req.params.id,{fields:Object.keys(b)});await c.query('COMMIT');res.json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:'El correo ya está utilizado.'});throw e;}finally{c.release();}
});

app.get('/api/me',auth,(req,res)=>res.json({user:req.user}));
app.get('/api/bootstrap-data',auth,async(req,res)=>{const gym=await pool.query('SELECT id,name,slug,currency,timezone,phone,address,settings FROM gyms WHERE id=$1',[req.user.gym_id]);res.json({gym:gym.rows[0],modules:['dashboard','access','students','instructors','plans','payments','cashbox','routines','nutrition','progress','reports','audit','notifications','assistant','users','settings']});});
// --- Fase 10: rutinas, nutrición y seguimiento de progreso ---
const trainingWriterRoles=['owner','admin','employee','instructor'];
const objectSchema=z.record(z.any()).refine(v=>Object.keys(v).length<=60,'El objeto contiene demasiados campos.');
async function ensureStudentInGym(c,gymId,studentId){
  const q=await c.query("SELECT id,status FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL",[gymId,studentId]);
  return q.rowCount?q.rows[0]:null;
}
app.get('/api/routines',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='r.gym_id=$1';
  if(req.user.role==='student'){
    if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});
    params.push(req.user.student_id);where+=' AND r.student_id=$2';
  }else if(req.user.role==='instructor'){
    params.push(req.user.id);where+=' AND r.instructor_id=$2';
  }else if(req.query.studentId){if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador inválido.'});params.push(req.query.studentId);where+=' AND r.student_id=$2';}
  const q=await pool.query(`SELECT r.id,r.student_id,r.instructor_id,r.title,r.goal,r.starts_on,r.ends_on,r.content,r.created_at,r.updated_at,s.full_name AS student_name FROM routines r LEFT JOIN students s ON s.gym_id=r.gym_id AND s.id=r.student_id WHERE ${where} ORDER BY r.created_at DESC LIMIT 300`,params);
  res.json({items:q.rows});
});
app.post('/api/routines',auth,async(req,res)=>{
  if(!trainingWriterRoles.includes(req.user.role))return res.status(403).json({error:'No tenés permisos para asignar rutinas.'});
  const b=z.object({studentId:uuid.nullable().optional(),instructorId:uuid.nullable().optional(),title:z.string().trim().min(2).max(140),goal:z.string().max(500).optional().nullable(),startsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),endsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),content:objectSchema.default({})}).strict().parse(req.body);
  if(b.startsOn&&b.endsOn&&b.endsOn<b.startsOn)return res.status(400).json({error:'La fecha de finalización no puede ser anterior al inicio.'});
  if(req.user.role==='instructor'&&b.instructorId&&b.instructorId!==req.user.id)return res.status(403).json({error:'Un instructor solo puede asignarse como responsable.'});
  const studentId=b.studentId||null;const instructorId=req.user.role==='instructor'?req.user.id:(b.instructorId||null);
  const c=await pool.connect();try{await c.query('BEGIN');
    if(studentId){const st=await ensureStudentInGym(c,req.user.gym_id,studentId);if(!st||st.status!=='active'){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno inexistente o inactivo.'});}}
    if(instructorId){const ins=await c.query("SELECT id FROM users WHERE gym_id=$1 AND id=$2 AND active=true AND role='instructor'",[req.user.gym_id,instructorId]);if(!ins.rowCount){await c.query('ROLLBACK');return res.status(400).json({error:'El instructor asignado no existe o no está activo.'});}}
    const q=await c.query('INSERT INTO routines(gym_id,student_id,instructor_id,title,goal,starts_on,ends_on,content) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[req.user.gym_id,studentId,instructorId,b.title,b.goal||null,b.startsOn||null,b.endsOn||null,JSON.stringify(b.content)]);
    await audit(c,req,'CREATE','routine',q.rows[0].id,{studentId,instructorId});await c.query('COMMIT');res.status(201).json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.patch('/api/routines/:id',auth,async(req,res)=>{
  if(!trainingWriterRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const b=z.object({title:z.string().trim().min(2).max(140).optional(),goal:z.string().max(500).nullable().optional(),startsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),endsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),content:objectSchema.optional()}).strict().parse(req.body);
  if(!Object.keys(b).length)return res.status(400).json({error:'No hay cambios para guardar.'});
  const cols={title:'title',goal:'goal',startsOn:'starts_on',endsOn:'ends_on',content:'content'};const keys=Object.keys(b);const vals=keys.map(k=>k==='content'?JSON.stringify(b[k]):b[k]);const sets=keys.map((k,i)=>`${cols[k]}=$${i+1}${k==='content'?'::jsonb':''}`);
  const c=await pool.connect();try{await c.query('BEGIN');const q=await c.query(`UPDATE routines SET ${sets.join(',')},updated_at=now() WHERE gym_id=$${keys.length+1} AND id=$${keys.length+2} ${req.user.role==='instructor'?`AND instructor_id=$${keys.length+3}`:''} RETURNING *`,[...vals,req.user.gym_id,req.params.id,...(req.user.role==='instructor'?[req.user.id]:[])]);if(!q.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Rutina no encontrada o no asignada a este instructor.'});}await audit(c,req,'UPDATE','routine',req.params.id,{fields:keys});await c.query('COMMIT');res.json(q.rows[0]);}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.get('/api/nutrition-plans',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='n.gym_id=$1';
  if(req.user.role==='student'){if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});params.push(req.user.student_id);where+=' AND n.student_id=$2';}
  else if(req.query.studentId){if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador inválido.'});params.push(req.query.studentId);where+=' AND n.student_id=$2';}
  const q=await pool.query(`SELECT n.id,n.student_id,n.title,n.content,n.created_by,n.created_at,n.updated_at,s.full_name AS student_name FROM nutrition_plans n JOIN students s ON s.gym_id=n.gym_id AND s.id=n.student_id WHERE ${where} ORDER BY n.created_at DESC LIMIT 200`,params);res.json({items:q.rows});
});
app.post('/api/nutrition-plans',auth,async(req,res)=>{
  if(!adminRoles.includes(req.user.role)&&!['employee'].includes(req.user.role))return res.status(403).json({error:'Solo administración o personal autorizado puede asignar planes nutricionales.'});
  const b=z.object({studentId:uuid,title:z.string().trim().min(2).max(140),content:objectSchema}).strict().parse(req.body);
  const c=await pool.connect();try{await c.query('BEGIN');const st=await ensureStudentInGym(c,req.user.gym_id,b.studentId);if(!st||st.status!=='active'){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno inexistente o inactivo.'});}
    const q=await c.query('INSERT INTO nutrition_plans(gym_id,student_id,title,content,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *',[req.user.gym_id,b.studentId,b.title,JSON.stringify(b.content),req.user.id]);await audit(c,req,'CREATE','nutrition_plan',q.rows[0].id,{studentId:b.studentId});await c.query('COMMIT');res.status(201).json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.patch('/api/nutrition-plans/:id',auth,async(req,res)=>{
  if(!adminRoles.includes(req.user.role)&&req.user.role!=='employee')return res.status(403).json({error:'Acceso denegado.'});if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const b=z.object({title:z.string().trim().min(2).max(140).optional(),content:objectSchema.optional()}).strict().parse(req.body);if(!Object.keys(b).length)return res.status(400).json({error:'No hay cambios para guardar.'});
  const q=await pool.query('UPDATE nutrition_plans SET title=COALESCE($3,title),content=COALESCE($4::jsonb,content),updated_at=now() WHERE gym_id=$1 AND id=$2 RETURNING *',[req.user.gym_id,req.params.id,b.title??null,b.content?JSON.stringify(b.content):null]);if(!q.rowCount)return res.status(404).json({error:'Plan nutricional no encontrado.'});await audit(pool,req,'UPDATE','nutrition_plan',req.params.id,{fields:Object.keys(b)});res.json(q.rows[0]);
});
app.get('/api/progress',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='p.gym_id=$1';if(req.user.role==='student'){if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});params.push(req.user.student_id);where+=' AND p.student_id=$2';}else if(req.query.studentId){if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador inválido.'});params.push(req.query.studentId);where+=' AND p.student_id=$2';}
  const q=await pool.query(`SELECT p.id,p.student_id,p.measured_at,p.metrics,p.notes,p.created_by,s.full_name AS student_name FROM progress_records p JOIN students s ON s.gym_id=p.gym_id AND s.id=p.student_id WHERE ${where} ORDER BY p.measured_at DESC LIMIT 300`,params);res.json({items:q.rows});
});
app.post('/api/progress',auth,async(req,res)=>{
  if(!trainingWriterRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});
  const b=z.object({studentId:uuid,measuredAt:z.string().datetime().optional(),metrics:objectSchema,notes:z.string().max(2000).optional().nullable()}).strict().parse(req.body);
  const c=await pool.connect();try{await c.query('BEGIN');const st=await ensureStudentInGym(c,req.user.gym_id,b.studentId);if(!st){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno no encontrado.'});}
    const q=await c.query('INSERT INTO progress_records(gym_id,student_id,measured_at,metrics,notes,created_by) VALUES($1,$2,COALESCE($3::timestamptz,now()),$4,$5,$6) RETURNING *',[req.user.gym_id,b.studentId,b.measuredAt||null,JSON.stringify(b.metrics),b.notes||null,req.user.id]);await audit(c,req,'CREATE','progress_record',q.rows[0].id,{studentId:b.studentId});await c.query('COMMIT');res.status(201).json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});

// Allowlist: no client-supplied SQL identifiers. Tenant is always taken from the signed-in account.
const resources={students:{table:'students',order:'created_at DESC'},instructors:{table:'instructors',order:'created_at DESC'},plans:{table:'plans',order:'created_at DESC'},memberships:{table:'memberships',order:'created_at DESC'},payments:{table:'payments',order:'paid_at DESC'},attendances:{table:'attendances',order:'entered_at DESC'},routines:{table:'routines',order:'created_at DESC'},nutrition:{table:'nutrition_plans',order:'created_at DESC'},progress:{table:'progress_records',order:'measured_at DESC'},debts:{table:'debts',order:'created_at DESC'},cashSessions:{table:'cash_sessions',order:'opened_at DESC'},cashMovements:{table:'cash_movements',order:'created_at DESC'}};
app.get('/api/resources/:resource',auth,async(req,res)=>{const r=resources[req.params.resource];if(!r)return res.status(404).json({error:'Recurso no disponible.'});const limit=Math.min(Math.max(Number(req.query.limit)||100,1),500);const offset=Math.max(Number(req.query.offset)||0,0);let sql=`SELECT * FROM ${r.table} WHERE gym_id=$1`;let params=[req.user.gym_id];if(req.user.role==='student'){const owned={students:'id',memberships:'student_id',payments:'student_id',attendances:'student_id',routines:'student_id',nutrition:'student_id',progress:'student_id',debts:'student_id'};const col=owned[req.params.resource];if(!col||!req.user.student_id)return res.status(403).json({error:'El portal no permite consultar este recurso.'});sql+=` AND ${col}=$2`;params.push(req.user.student_id);}sql+=` ORDER BY ${r.order} LIMIT $${params.length+1} OFFSET $${params.length+2}`;params.push(limit,offset);const q=await pool.query(sql,params);res.json({items:q.rows,limit,offset});});
app.post('/api/resources/:resource',auth,async(req,res)=>{if(['payments','cashSessions','cashMovements','attendances','debts','memberships','routines','nutrition','progress'].includes(req.params.resource))return res.status(405).json({error:'Esta operación debe realizarse mediante el endpoint transaccional correspondiente.'});const r=resources[req.params.resource];if(!r)return res.status(404).json({error:'Recurso no disponible.'});if(req.user.role==='student')return res.status(403).json({error:'Acceso denegado.'});const data=z.record(z.any()).safeParse(req.body);if(!data.success)return res.status(400).json({error:'Datos inválidos.'});const allowed={students:['member_number','dni','full_name','phone','email','birth_date','photo_url','status','data'],instructors:['full_name','phone','email','active','data'],plans:['name','price','duration_days','description','active','data'],memberships:['student_id','plan_id','starts_on','ends_on','status','price','data'],payments:['student_id','membership_id','amount','currency','method','receipt_number','adjustment','data'],attendances:['student_id','entered_at','exited_at','data'],routines:['student_id','instructor_id','title','goal','starts_on','ends_on','content'],nutrition:['student_id','title','content'],progress:['student_id','metrics','notes'],debts:['student_id','amount','balance','description','status'],cashSessions:['opened_by','opening_amount','status','data'],cashMovements:['cash_session_id','kind','amount','concept','payment_id']}[req.params.resource];const fields=Object.keys(data.data).filter(k=>allowed.includes(k));if(!fields.length)return res.status(400).json({error:'No hay campos válidos para guardar.'});const vals=fields.map(k=>data.data[k]);const cols=['gym_id',...fields];const params=[req.user.gym_id,...vals];const placeholders=params.map((_,i)=>`$${i+1}`);try{const q=await pool.query(`INSERT INTO ${r.table} (${cols.join(',')}) VALUES (${placeholders.join(',')}) RETURNING *`,params);await pool.query('INSERT INTO audit_logs(gym_id,user_id,action,entity,entity_id,detail,ip) VALUES($1,$2,$3,$4,$5,$6,$7)',[req.user.gym_id,req.user.id,'CREATE',req.params.resource,q.rows[0].id,JSON.stringify({fields}),req.ip]);res.status(201).json(q.rows[0]);}catch(e){res.status(400).json({error:e.code==='23505'?'El registro ya existe o duplica un dato único.':'No se pudo guardar el registro.'});}});
app.get('/api/audit',auth,requireRole('owner','admin'),async(req,res)=>{const q=await pool.query('SELECT id,user_id,action,entity,entity_id,detail,ip,created_at FROM audit_logs WHERE gym_id=$1 ORDER BY created_at DESC LIMIT 300',[req.user.gym_id]);res.json({items:q.rows});});
// --- Operaciones transaccionales y CRUD controlado (fase 2) ---
const audit=async(c,req,action,entity,id,detail={})=>c.query('INSERT INTO audit_logs(gym_id,user_id,action,entity,entity_id,detail,ip) VALUES($1,$2,$3,$4,$5,$6,$7)',[req.user.gym_id,req.user.id,action,entity,id,JSON.stringify(detail),req.ip]);
const entityConfig={students:{table:'students',fields:['member_number','dni','full_name','phone','email','birth_date','photo_url','status','data'],required:['member_number','full_name']},instructors:{table:'instructors',fields:['full_name','phone','email','active','data'],required:['full_name']},plans:{table:'plans',fields:['name','price','duration_days','description','active','data'],required:['name','price','duration_days']}};
app.put('/api/resources/:resource/:id',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});const cfg=entityConfig[req.params.resource];if(!cfg||!uuid.safeParse(req.params.id).success)return res.status(404).json({error:'Recurso no disponible.'});const body=z.record(z.any()).safeParse(req.body);if(!body.success)return res.status(400).json({error:'Datos inválidos.'});const keys=Object.keys(body.data).filter(k=>cfg.fields.includes(k));if(!keys.length)return res.status(400).json({error:'No hay campos editables.'});const values=keys.map(k=>body.data[k]);const sets=keys.map((k,i)=>`${k}=$${i+1}`);try{const q=await pool.query(`UPDATE ${cfg.table} SET ${sets.join(',')},updated_at=now() WHERE gym_id=$${keys.length+1} AND id=$${keys.length+2} AND ${cfg.table==='students'?'deleted_at IS NULL':'TRUE'} RETURNING *`,[...values,req.user.gym_id,req.params.id]);if(!q.rowCount)return res.status(404).json({error:'Registro no encontrado.'});await audit(pool,req,'UPDATE',req.params.resource,req.params.id,{fields:keys});res.json(q.rows[0]);}catch(e){res.status(e.code==='23505'?409:400).json({error:e.code==='23505'?'El dato ya está registrado.':'No se pudo actualizar.'});}});
app.delete('/api/resources/:resource/:id',auth,async(req,res)=>{if(!adminRoles.includes(req.user.role))return res.status(403).json({error:'Solo un administrador puede eliminar registros.'});const cfg={students:'students',instructors:'instructors',plans:'plans',routines:'routines',nutrition:'nutrition_plans'}[req.params.resource];if(!cfg||!uuid.safeParse(req.params.id).success)return res.status(404).json({error:'Recurso no disponible.'});const c=await pool.connect();try{await c.query('BEGIN');let q;if(cfg==='students')q=await c.query('UPDATE students SET deleted_at=now(),status=\'inactive\',updated_at=now() WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL RETURNING id',[req.user.gym_id,req.params.id]);else q=await c.query(`DELETE FROM ${cfg} WHERE gym_id=$1 AND id=$2 RETURNING id`,[req.user.gym_id,req.params.id]);if(!q.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Registro no encontrado.'});}await audit(c,req,'DELETE',req.params.resource,req.params.id);await c.query('COMMIT');res.json({ok:true,id:req.params.id});}catch(e){await c.query('ROLLBACK');res.status(409).json({error:'No se puede eliminar: existen registros relacionados o la operación no es válida.'});}finally{c.release();}});

app.post('/api/attendance/entry',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});const b=z.object({studentId:uuid}).parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');const s=await c.query("SELECT id,status FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL FOR UPDATE",[req.user.gym_id,b.studentId]);if(!s.rowCount||s.rows[0].status!=='active'){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno inexistente o inactivo.'});}const q=await c.query('INSERT INTO attendances(gym_id,student_id,registered_by) VALUES($1,$2,$3) RETURNING *',[req.user.gym_id,b.studentId,req.user.id]);await audit(c,req,'ENTRY','attendance',q.rows[0].id);await c.query('COMMIT');res.status(201).json(q.rows[0]);}catch(e){await c.query('ROLLBACK');res.status(e.code==='23505'?409:400).json({error:e.code==='23505'?'El alumno ya tiene un ingreso abierto.':'No se pudo registrar el ingreso.'});}finally{c.release();}});
app.post('/api/attendance/:id/exit',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});const q=await pool.query('UPDATE attendances SET exited_at=now() WHERE gym_id=$1 AND id=$2 AND exited_at IS NULL RETURNING *',[req.user.gym_id,req.params.id]);if(!q.rowCount)return res.status(404).json({error:'No existe un ingreso abierto con ese identificador.'});await audit(pool,req,'EXIT','attendance',req.params.id);res.json(q.rows[0]);});

app.get('/api/cash/current',auth,async(req,res)=>{
  const q=await pool.query(`SELECT s.*,
    COALESCE(SUM(CASE WHEN m.kind='income' THEN m.amount ELSE -m.amount END),0)::numeric(14,2) AS net_movements,
    (s.opening_amount+COALESCE(SUM(CASE WHEN m.kind='income' THEN m.amount ELSE -m.amount END),0))::numeric(14,2) AS expected_amount_live
    FROM cash_sessions s LEFT JOIN cash_movements m ON m.gym_id=s.gym_id AND m.cash_session_id=s.id
    WHERE s.gym_id=$1 AND s.status='open' GROUP BY s.id ORDER BY s.opened_at DESC LIMIT 1`,[req.user.gym_id]);
  res.json({session:q.rows[0]||null});
});
app.get('/api/cash/:id/movements',auth,async(req,res)=>{
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const session=await pool.query('SELECT id,status,opened_at,closed_at,opening_amount,expected_amount,counted_amount,difference FROM cash_sessions WHERE gym_id=$1 AND id=$2',[req.user.gym_id,req.params.id]);
  if(!session.rowCount)return res.status(404).json({error:'Caja no encontrada.'});
  const q=await pool.query('SELECT id,kind,amount,concept,payment_id,created_by,created_at FROM cash_movements WHERE gym_id=$1 AND cash_session_id=$2 ORDER BY created_at DESC LIMIT 1000',[req.user.gym_id,req.params.id]);
  res.json({session:session.rows[0],items:q.rows});
});
app.post('/api/cash/open',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});const b=z.object({openingAmount:z.number().finite().min(0)}).parse(req.body);try{const q=await pool.query('INSERT INTO cash_sessions(gym_id,opened_by,opening_amount) VALUES($1,$2,$3) RETURNING *',[req.user.gym_id,req.user.id,b.openingAmount]);await audit(pool,req,'OPEN','cash_session',q.rows[0].id,{openingAmount:b.openingAmount});res.status(201).json(q.rows[0]);}catch(e){res.status(e.code==='23505'?409:400).json({error:e.code==='23505'?'Ya existe una caja abierta.':'No se pudo abrir la caja.'});}});
app.post('/api/cash/:id/movements',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});const b=z.object({kind:z.enum(['income','expense']),amount:z.number().finite().positive(),concept:z.string().min(2).max(240)}).parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');const s=await c.query("SELECT id FROM cash_sessions WHERE gym_id=$1 AND id=$2 AND status='open' FOR UPDATE",[req.user.gym_id,req.params.id]);if(!s.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'La caja no está abierta.'});}const q=await c.query('INSERT INTO cash_movements(gym_id,cash_session_id,kind,amount,concept,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[req.user.gym_id,req.params.id,b.kind,b.amount,b.concept,req.user.id]);await audit(c,req,'CREATE','cash_movement',q.rows[0].id,b);await c.query('COMMIT');res.status(201).json(q.rows[0]);}catch(e){await c.query('ROLLBACK');res.status(400).json({error:'No se pudo registrar el movimiento.'});}finally{c.release();}});
app.post('/api/cash/:id/close',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});const b=z.object({countedAmount:z.number().finite().min(0)}).parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');const s=await c.query("SELECT * FROM cash_sessions WHERE gym_id=$1 AND id=$2 AND status='open' FOR UPDATE",[req.user.gym_id,req.params.id]);if(!s.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Caja abierta no encontrada.'});}const m=await c.query("SELECT COALESCE(SUM(CASE WHEN kind='income' THEN amount ELSE -amount END),0) AS net FROM cash_movements WHERE gym_id=$1 AND cash_session_id=$2",[req.user.gym_id,req.params.id]);const expected=Number(s.rows[0].opening_amount)+Number(m.rows[0].net);const q=await c.query("UPDATE cash_sessions SET status='closed',closed_at=now(),closed_by=$3,expected_amount=$4,counted_amount=$5,difference=$5-$4 WHERE gym_id=$1 AND id=$2 RETURNING *",[req.user.gym_id,req.params.id,req.user.id,expected,b.countedAmount]);await audit(c,req,'CLOSE','cash_session',req.params.id,{expected,counted:b.countedAmount,difference:b.countedAmount-expected});await c.query('COMMIT');res.json(q.rows[0]);}catch(e){await c.query('ROLLBACK');res.status(400).json({error:'No se pudo cerrar la caja.'});}finally{c.release();}});

app.post('/api/payments',auth,async(req,res)=>{if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});const b=z.object({studentId:uuid,membershipId:uuid.optional(),amount:z.number().finite().positive(),method:z.string().min(2).max(40),adjustment:z.number().finite().default(0),cashSessionId:uuid.optional(),receiptNumber:z.string().max(80).optional(),debtId:uuid.optional()}).parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');const st=await c.query("SELECT id FROM students WHERE gym_id=$1 AND id=$2 AND status='active' AND deleted_at IS NULL FOR UPDATE",[req.user.gym_id,b.studentId]);if(!st.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno inexistente o inactivo.'});}const isCash=['efectivo','cash'].includes(b.method.toLowerCase());if(isCash&&!b.cashSessionId){await c.query('ROLLBACK');return res.status(409).json({error:'Para cobrar en efectivo se requiere una caja abierta.'});}if(b.cashSessionId){const cs=await c.query("SELECT id FROM cash_sessions WHERE gym_id=$1 AND id=$2 AND status='open' FOR UPDATE",[req.user.gym_id,b.cashSessionId]);if(!cs.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'La caja no está abierta.'});}}if(b.membershipId){const m=await c.query('SELECT id FROM memberships WHERE gym_id=$1 AND id=$2 AND student_id=$3',[req.user.gym_id,b.membershipId,b.studentId]);if(!m.rowCount){await c.query('ROLLBACK');return res.status(400).json({error:'La membresía no pertenece a este gimnasio.'});}}const gym=await c.query('SELECT currency FROM gyms WHERE id=$1',[req.user.gym_id]);const total=Number((b.amount+b.adjustment).toFixed(2));if(total<=0){await c.query('ROLLBACK');return res.status(400).json({error:'El total debe ser mayor a cero.'});}const p=await c.query('INSERT INTO payments(gym_id,student_id,membership_id,amount,currency,method,receipt_number,adjustment,created_by,data) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',[req.user.gym_id,b.studentId,b.membershipId||null,total,gym.rows[0].currency,b.method,b.receiptNumber||null,b.adjustment,req.user.id,JSON.stringify({baseAmount:b.amount})]);if(isCash)await c.query("INSERT INTO cash_movements(gym_id,cash_session_id,kind,amount,concept,payment_id,created_by) VALUES($1,$2,'income',$3,$4,$5,$6)",[req.user.gym_id,b.cashSessionId,total,'Cobro '+(b.receiptNumber||p.rows[0].id),p.rows[0].id,req.user.id]);if(b.debtId){const d=await c.query("SELECT id,balance FROM debts WHERE gym_id=$1 AND id=$2 AND student_id=$3 AND status='open' FOR UPDATE",[req.user.gym_id,b.debtId,b.studentId]);if(!d.rowCount||total>Number(d.rows[0].balance)){await c.query('ROLLBACK');return res.status(400).json({error:'La deuda no existe o el importe supera el saldo pendiente.'});}const balance=Number((Number(d.rows[0].balance)-total).toFixed(2));await c.query("UPDATE debts SET balance=$3,status=$4,updated_at=now() WHERE gym_id=$1 AND id=$2",[req.user.gym_id,b.debtId,balance,balance===0?'paid':'open']);await c.query('INSERT INTO payment_allocations(gym_id,payment_id,debt_id,amount,created_by) VALUES($1,$2,$3,$4,$5)',[req.user.gym_id,p.rows[0].id,b.debtId,total,req.user.id]);}await audit(c,req,'CREATE','payment',p.rows[0].id,{amount:total,method:b.method});await c.query('COMMIT');res.status(201).json(p.rows[0]);}catch(e){await c.query('ROLLBACK');res.status(400).json({error:'No se pudo registrar el pago. Verificá los datos y la caja.'});}finally{c.release();}});


// --- SOFTECHMA platform licensing (one-time license issuance and activation) ---
const platformLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});

app.post('/api/softechma/session', platformLoginLimiter, (req, res) => {
  const parsed = z.object({
    adminKey: z.string().min(32).max(500)
  }).safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: 'Datos de acceso inválidos.' });
  }

  const expected = Buffer.from(process.env.PLATFORM_ADMIN_KEY || '');
  const supplied = Buffer.from(parsed.data.adminKey);

  if (
    expected.length < 32 ||
    supplied.length !== expected.length ||
    !crypto.timingSafeEqual(supplied, expected)
  ) {
    return res.status(403).json({
      error: 'Clave de administración incorrecta.'
    });
  }

  const token = jwt.sign(
    { scope: 'platform-admin' },
    JWT_SECRET,
    {
      subject: 'softechma-admin',
      issuer: 'softechma-platform',
      audience: 'softechma-admin',
      expiresIn: '30m'
    }
  );

  return res.json({ token, expiresIn: 1800 });
});

const platformAdmin = (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ')
      ? header.slice(7)
      : '';

    const payload = jwt.verify(token, JWT_SECRET, {
      issuer: 'softechma-platform',
      audience: 'softechma-admin'
    });

    if (payload.scope !== 'platform-admin') {
      throw new Error('Permiso inválido');
    }

    req.platformAdmin = true;
    next();
  } catch {
    return res.status(403).json({
      error: 'Acceso reservado a la administración de SOFTECHMA.'
    });
  }
};
const hashLicense=k=>crypto.createHash('sha256').update(k).digest('hex');
app.post('/api/softechma/licenses',platformAdmin,async(req,res)=>{try{const b=z.object({edition:z.enum(['STANDARD','PRO','ENTERPRISE']).default('STANDARD'),maxUsers:z.number().int().min(1).max(10000).default(25),notes:z.string().max(500).optional()}).parse(req.body);const raw='SOFT-GYM-'+crypto.randomBytes(24).toString('hex').toUpperCase();const q=await pool.query("INSERT INTO license_keys(key_hash,product,edition,max_users,notes,status) VALUES($1,'GYM_MANAGEMENT',$2,$3,$4,'issued') RETURNING id,product,edition,max_users,status,created_at",[hashLicense(raw),b.edition,b.maxUsers,b.notes||null]);res.status(201).json({license:q.rows[0],licenseKey:raw,warning:'Copiá y guardá esta clave: se muestra una sola vez.'});}catch(e){res.status(400).json({error:e.issues?.[0]?.message||'No se pudo emitir la licencia.'});}});
app.get('/api/softechma/licenses',platformAdmin,async(_req,res)=>{const q=await pool.query('SELECT id,product,edition,max_users,status,created_at,activated_at,activated_gym_id,notes FROM license_keys ORDER BY created_at DESC LIMIT 500');res.json({items:q.rows});});
app.patch('/api/softechma/licenses/:id',platformAdmin,async(req,res)=>{if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});try{const b=z.object({status:z.enum(['issued','suspended','revoked'])}).parse(req.body);const q=await pool.query("UPDATE license_keys SET status=$2,updated_at=now() WHERE id=$1 AND status<>'activated' RETURNING id,status",[req.params.id,b.status]);if(!q.rowCount)return res.status(409).json({error:'La licencia no existe o ya fue activada; requiere gestión especial.'});res.json(q.rows[0]);}catch(e){res.status(400).json({error:'No se pudo actualizar la licencia.'});}});
app.get('/api/softechma/overview',platformAdmin,async(_req,res)=>{
  const [licenses,gyms,users]=await Promise.all([
    pool.query(`SELECT COUNT(*)::int total,
      COUNT(*) FILTER (WHERE status='issued')::int issued,
      COUNT(*) FILTER (WHERE status='activated')::int activated,
      COUNT(*) FILTER (WHERE status='suspended')::int suspended,
      COUNT(*) FILTER (WHERE status='revoked')::int revoked
      FROM license_keys WHERE product='GYM_MANAGEMENT'`),
    pool.query(`SELECT COUNT(*)::int total,COUNT(*) FILTER (WHERE status='active')::int active,
      COUNT(*) FILTER (WHERE status<>'active')::int inactive FROM gyms`),
    pool.query(`SELECT COUNT(*)::int total,COUNT(*) FILTER (WHERE u.active AND g.status='active' AND l.status='active')::int active
      FROM users u JOIN gyms g ON g.id=u.gym_id JOIN licenses l ON l.gym_id=g.id`)
  ]);
  res.json({licenses:licenses.rows[0],gyms:gyms.rows[0],users:users.rows[0]});
});
app.get('/api/softechma/gyms',platformAdmin,async(_req,res)=>{
  const q=await pool.query(`SELECT g.id,g.name,g.slug,g.status AS gym_status,g.currency,g.created_at,
    l.edition,l.status AS license_status,l.max_users,l.expires_at,
    (SELECT COUNT(*)::int FROM users u WHERE u.gym_id=g.id AND u.active=true) AS active_users
    FROM gyms g LEFT JOIN licenses l ON l.gym_id=g.id ORDER BY g.created_at DESC LIMIT 500`);
  res.json({items:q.rows});
});
app.patch('/api/softechma/gyms/:id',platformAdmin,async(req,res)=>{
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  try{
    const b=z.object({gymStatus:z.enum(['active','suspended','closed']).optional(),licenseStatus:z.enum(['active','suspended','revoked','expired']).optional()}).strict().refine(v=>Object.keys(v).length>0).parse(req.body);
    const c=await pool.connect();
    try{
      await c.query('BEGIN');
      const found=await c.query('SELECT id FROM gyms WHERE id=$1 FOR UPDATE',[req.params.id]);
      if(!found.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Gimnasio no encontrado.'});}
      if(b.gymStatus)await c.query('UPDATE gyms SET status=$2,updated_at=now() WHERE id=$1',[req.params.id,b.gymStatus]);
      if(b.licenseStatus){const u=await c.query('UPDATE licenses SET status=$2 WHERE gym_id=$1 RETURNING status',[req.params.id,b.licenseStatus]);if(!u.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Licencia de gimnasio no encontrada.'});}}
      await c.query('COMMIT');
      const q=await pool.query(`SELECT g.id,g.name,g.slug,g.status AS gym_status,l.status AS license_status,l.edition,l.max_users,l.expires_at FROM gyms g LEFT JOIN licenses l ON l.gym_id=g.id WHERE g.id=$1`,[req.params.id]);
      res.json(q.rows[0]);
    }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
  }catch(e){if(e?.name==='ZodError')return res.status(400).json({error:e.issues?.[0]?.message||'Datos inválidos.'});throw e;}
});

// --- SOFTECHMA: creación de cuentas de prueba por 72 horas ---
app.post('/api/softechma/trials', sensitiveActionLimiter, platformAdmin, async (req, res) => {
  let c;
  try {
    const b = z.object({
      gymName: z.string().trim().min(2).max(120)
    }).strict().parse(req.body);

    const slug = 'prueba-' + crypto.randomBytes(6).toString('hex');
    const username = 'prueba-' + crypto.randomBytes(4).toString('hex');
    const password = crypto.randomBytes(18).toString('base64url');
    const trialSecret = crypto.randomBytes(32).toString('hex');
    const licenseHash = crypto.createHash('sha256').update(trialSecret).digest('hex');

    c = await pool.connect();
    await c.query('BEGIN');

    const gym = await c.query(
      `INSERT INTO gyms(name,slug,currency)
       VALUES($1,$2,'ARS') RETURNING id,name,slug`,
      [b.gymName, slug]
    );

    const user = await c.query(
      `INSERT INTO users(gym_id,username,full_name,password_hash,role,permissions)
       VALUES($1,$2,'Administrador de prueba',$3,'admin',$4)
       RETURNING id,username,role`,
      [gym.rows[0].id, username, await bcrypt.hash(password, 12), JSON.stringify(['*'])]
    );

    const license = await c.query(
      `INSERT INTO licenses(
        gym_id,license_hash,product,edition,status,
        issued_at,activated_at,expires_at,max_users,metadata
      )
      VALUES($1,$2,'GYM_MANAGEMENT','STANDARD','active',
        now(),now(),now() + interval '72 hours',25,$3)
      RETURNING expires_at`,
      [gym.rows[0].id, licenseHash, JSON.stringify({trial: true, trialHours: 72})]
    );

    await c.query('COMMIT');

    res.status(201).json({
      message: 'Cuenta de prueba creada por 72 horas.',
      gym: gym.rows[0],
      user: user.rows[0],
      password,
      expiresAt: license.rows[0].expires_at,
      warning: 'Guardá estas credenciales: la contraseña se muestra una sola vez.'
    });
  } catch (e) {
    if (c) await c.query('ROLLBACK');
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: e.issues?.[0]?.message || 'Datos inválidos.'});
    }
    if (e?.code === '23505') {
      return res.status(409).json({error: 'No se pudo generar un identificador único. Intentá nuevamente.'});
    }
    throw e;
  } finally {
    c?.release();
  }
});

app.post('/api/license/activate',sensitiveActionLimiter,async(req,res)=>{try{const b=z.object({licenseKey:z.string().min(20).max(200),gymName:z.string().min(2).max(120),slug:z.string().regex(/^[a-z0-9-]{2,60}$/),username:z.string().min(3).max(60),fullName:z.string().min(2).max(120),password:z.string().min(12).max(200),currency:z.string().length(3).default('ARS')}).parse(req.body);const c=await pool.connect();try{await c.query('BEGIN');const key=await c.query("SELECT * FROM license_keys WHERE key_hash=$1 AND status='issued' AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE",[hashLicense(b.licenseKey)]);if(!key.rowCount){await c.query('ROLLBACK');return res.status(403).json({error:'Licencia inválida, vencida o ya utilizada.'});}const g=(await c.query('INSERT INTO gyms(name,slug,currency) VALUES($1,$2,$3) RETURNING id',[b.gymName,b.slug,b.currency])).rows[0];const u=(await c.query("INSERT INTO users(gym_id,username,full_name,password_hash,role,permissions) VALUES($1,$2,$3,$4,'owner',$5) RETURNING id,username,full_name,role,permissions",[g.id,b.username,b.fullName,await bcrypt.hash(b.password,12),JSON.stringify(['*'])])).rows[0];await c.query("INSERT INTO licenses(gym_id,license_hash,product,edition,status,activated_at,max_users,metadata) VALUES($1,$2,$3,$4,'active',now(),$5,$6)",[g.id,hashLicense(b.licenseKey),key.rows[0].product,key.rows[0].edition,key.rows[0].max_users,JSON.stringify({licenseKeyId:key.rows[0].id})]);await c.query("UPDATE license_keys SET status='activated',activated_at=now(),activated_gym_id=$2,updated_at=now() WHERE id=$1",[key.rows[0].id,g.id]);await c.query('COMMIT');res.status(201).json({message:'Licencia activada e instalación creada.',gym:{id:g.id,slug:b.slug,name:b.gymName},owner:{id:u.id,username:u.username,role:u.role}});}catch(e){await c.query('ROLLBACK');if(e.code==='23505')return res.status(409).json({error:'El identificador del gimnasio o usuario ya existe.'});throw e;}finally{c.release();}}catch(e){res.status(400).json({error:e.issues?.[0]?.message||'No se pudo activar la licencia.'});}});

// Listar cuentas de prueba de SOFTECHMA
app.get('/api/softechma/trials', sensitiveActionLimiter, platformAdmin, async (req, res) => {
  const result = await pool.query(`
    SELECT
      g.id AS gym_id,
      g.name AS gym_name,
      g.slug,
      u.id AS user_id,
      u.username,
      u.active AS user_active,
      l.status AS license_status,
      l.issued_at,
      l.expires_at,
      CASE
        WHEN l.status <> 'active' THEN l.status
        WHEN l.expires_at <= now() THEN 'expired'
        ELSE 'active'
      END AS trial_status
    FROM licenses l
    JOIN gyms g ON g.id = l.gym_id
    JOIN users u ON u.gym_id = g.id AND u.role = 'admin'
    WHERE l.metadata->>'trial' = 'true'
    ORDER BY l.issued_at DESC
  `);

  res.json({ trials: result.rows });
});

app.get('/api/license/status',auth,async(req,res)=>{const q=await pool.query('SELECT product,edition,status,issued_at,activated_at,expires_at,max_users FROM licenses WHERE gym_id=$1',[req.user.gym_id]);res.json(q.rows[0]||{status:'missing'});});


// --- Fase 7: dashboard, reportes, configuración y notificaciones ---
app.get('/api/dashboard/summary',auth,async(req,res)=>{
  const g=req.user.gym_id;
  const studentScope=req.user.role==='student'&&req.user.student_id;
  if(req.user.role==='student'){
    const [student,payments,attendance,routines,nutrition]=await Promise.all([
      pool.query('SELECT id,full_name,status FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL',[g,req.user.student_id]),
      pool.query('SELECT COALESCE(SUM(amount),0) total FROM payments WHERE gym_id=$1 AND student_id=$2',[g,req.user.student_id]),
      pool.query('SELECT COUNT(*)::int total FROM attendances WHERE gym_id=$1 AND student_id=$2',[g,req.user.student_id]),
      pool.query('SELECT COUNT(*)::int total FROM routines WHERE gym_id=$1 AND student_id=$2',[g,req.user.student_id]),
      pool.query('SELECT COUNT(*)::int total FROM nutrition_plans WHERE gym_id=$1 AND student_id=$2',[g,req.user.student_id])
    ]);
    return res.json({student:student.rows[0]||null,paymentsTotal:Number(payments.rows[0].total),attendances:attendance.rows[0].total,routines:routines.rows[0].total,nutritionPlans:nutrition.rows[0].total});
  }
  const [students,activeStudents,instructors,plans,payments,debt,cash,memberships]=await Promise.all([
    pool.query('SELECT COUNT(*)::int total FROM students WHERE gym_id=$1 AND deleted_at IS NULL',[g]),
    pool.query("SELECT COUNT(*)::int total FROM students WHERE gym_id=$1 AND status='active' AND deleted_at IS NULL",[g]),
    pool.query('SELECT COUNT(*)::int total FROM instructors WHERE gym_id=$1 AND active=true',[g]),
    pool.query('SELECT COUNT(*)::int total FROM plans WHERE gym_id=$1 AND active=true',[g]),
    pool.query("SELECT COALESCE(SUM(amount),0) total,COUNT(*)::int count FROM payments WHERE gym_id=$1 AND paid_at >= date_trunc('month',now())",[g]),
    pool.query("SELECT COALESCE(SUM(balance),0) total,COUNT(*)::int count FROM debts WHERE gym_id=$1 AND status='open'",[g]),
    pool.query("SELECT id,opening_amount,opened_at FROM cash_sessions WHERE gym_id=$1 AND status='open' LIMIT 1",[g]),
    pool.query("SELECT COUNT(*)::int total FROM memberships WHERE gym_id=$1 AND status='active' AND ends_on>=CURRENT_DATE",[g])
  ]);
  res.json({students:students.rows[0].total,activeStudents:activeStudents.rows[0].total,instructors:instructors.rows[0].total,activePlans:plans.rows[0].total,monthlyRevenue:Number(payments.rows[0].total),monthlyPayments:payments.rows[0].count,openDebt:Number(debt.rows[0].total),debtAccounts:debt.rows[0].count,openCash:cash.rows[0]||null,activeMemberships:memberships.rows[0].total});
});
app.get('/api/reports/financial',auth,requireRole('owner','admin'),async(req,res)=>{
  const from=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().parse(req.query.from);
  const to=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().parse(req.query.to);
  const params=[req.user.gym_id];let where='gym_id=$1';
  if(from){params.push(from);where+=` AND paid_at >= $${params.length}::date`;}
  if(to){params.push(to);where+=` AND paid_at < ($${params.length}::date + interval '1 day')`;}
  const q=await pool.query(`SELECT paid_at::date AS date,method,currency,COUNT(*)::int AS transactions,SUM(amount)::numeric(14,2) AS total FROM payments WHERE ${where} GROUP BY paid_at::date,method,currency ORDER BY date DESC,method`,params);
  res.json({items:q.rows});
});
app.patch('/api/settings/gym',auth,async(req,res)=>{
  if(!adminRoles.includes(req.user.role))return res.status(403).json({error:'Solo un administrador puede modificar la configuración.'});
  const b=z.object({name:z.string().min(2).max(120).optional(),currency:z.string().regex(/^[A-Z]{3}$/).optional(),timezone:z.string().min(3).max(80).optional(),phone:z.string().max(40).nullable().optional(),address:z.string().max(240).nullable().optional(),settings:z.record(z.any()).optional()}).strict().parse(req.body);
  const keys=Object.keys(b);if(!keys.length)return res.status(400).json({error:'No hay cambios para guardar.'});
  const vals=keys.map(k=>k==='settings'?JSON.stringify(b[k]):b[k]);const sets=keys.map((k,i)=>`${k}=$${i+1}${k==='settings'?'::jsonb':''}`);
  const q=await pool.query(`UPDATE gyms SET ${sets.join(',')},updated_at=now() WHERE id=$${keys.length+1} RETURNING id,name,slug,currency,timezone,phone,address,settings`,[...vals,req.user.gym_id]);
  await audit(pool,req,'UPDATE','gym_settings',req.user.gym_id,{fields:keys});res.json(q.rows[0]);
});
app.get('/api/notifications',auth,async(req,res)=>{
  const q=await pool.query('SELECT id,title,body,kind,read_at,created_at FROM notifications WHERE gym_id=$1 AND (user_id IS NULL OR user_id=$2) ORDER BY created_at DESC LIMIT 100',[req.user.gym_id,req.user.id]);res.json({items:q.rows});
});
app.post('/api/notifications',auth,async(req,res)=>{
  if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});
  const b=z.object({title:z.string().min(2).max(140),body:z.string().min(1).max(2000),kind:z.enum(['info','success','warning','danger']).default('info'),userId:uuid.nullable().optional()}).parse(req.body);
  if(b.userId){const u=await pool.query('SELECT id FROM users WHERE gym_id=$1 AND id=$2',[req.user.gym_id,b.userId]);if(!u.rowCount)return res.status(400).json({error:'El usuario destinatario no pertenece a este gimnasio.'});}
  const q=await pool.query('INSERT INTO notifications(gym_id,user_id,title,body,kind,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,title,body,kind,created_at',[req.user.gym_id,b.userId||null,b.title,b.body,b.kind,req.user.id]);res.status(201).json(q.rows[0]);
});
app.post('/api/notifications/:id/read',auth,async(req,res)=>{
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const q=await pool.query('UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE gym_id=$1 AND id=$2 AND (user_id IS NULL OR user_id=$3) RETURNING id,read_at',[req.user.gym_id,req.params.id,req.user.id]);if(!q.rowCount)return res.status(404).json({error:'Notificación no encontrada.'});res.json(q.rows[0]);
});
app.delete('/api/notifications/:id',auth,async(req,res)=>{
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const q=await pool.query('DELETE FROM notifications WHERE gym_id=$1 AND id=$2 AND (user_id IS NULL OR user_id=$3) RETURNING id',[req.user.gym_id,req.params.id,req.user.id]);if(!q.rowCount)return res.status(404).json({error:'Notificación no encontrada.'});res.json({ok:true,id:req.params.id});
});

// --- Fase 9: membresías, renovaciones y cuentas por cobrar ---
app.get('/api/memberships',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='m.gym_id=$1';
  if(req.user.role==='student'){
    if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});
    params.push(req.user.student_id);where+=' AND m.student_id=$2';
  } else if(req.query.studentId){
    if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador de alumno inválido.'});
    params.push(req.query.studentId);where+=` AND m.student_id=$${params.length}`;
  }
  const q=await pool.query(`SELECT m.*,s.full_name AS student_name,s.member_number,p.name AS plan_name FROM memberships m JOIN students s ON s.gym_id=m.gym_id AND s.id=m.student_id LEFT JOIN plans p ON p.gym_id=m.gym_id AND p.id=m.plan_id WHERE ${where} ORDER BY m.starts_on DESC LIMIT 500`,params);
  res.json({items:q.rows});
});
app.post('/api/memberships',auth,async(req,res)=>{
  if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});
  const b=z.object({studentId:uuid,planId:uuid.nullable().optional(),startsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),endsOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),price:z.number().finite().nonnegative().optional(),createDebt:z.boolean().default(true),description:z.string().max(240).optional()}).strict().parse(req.body);
  const c=await pool.connect();try{await c.query('BEGIN');
    const student=await c.query("SELECT id,status FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL FOR UPDATE",[req.user.gym_id,b.studentId]);
    if(!student.rowCount||student.rows[0].status!=='active'){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno inexistente o inactivo.'});}
    let plan=null;if(b.planId){const pq=await c.query('SELECT id,name,price,duration_days,active FROM plans WHERE gym_id=$1 AND id=$2 FOR SHARE',[req.user.gym_id,b.planId]);if(!pq.rowCount||!pq.rows[0].active){await c.query('ROLLBACK');return res.status(400).json({error:'El plan no existe o está inactivo.'});}plan=pq.rows[0];}
    const starts=new Date(`${b.startsOn}T00:00:00Z`);let ends=b.endsOn;
    if(!ends&&plan){const d=new Date(starts);d.setUTCDate(d.getUTCDate()+Number(plan.duration_days)-1);ends=d.toISOString().slice(0,10);}
    if(!ends){await c.query('ROLLBACK');return res.status(400).json({error:'Indicá la fecha de finalización o seleccioná un plan con duración.'});}
    if(ends<b.startsOn){await c.query('ROLLBACK');return res.status(400).json({error:'La fecha de finalización no puede ser anterior al inicio.'});}
    await c.query("UPDATE memberships SET status='expired' WHERE gym_id=$1 AND student_id=$2 AND status='active' AND ends_on<CURRENT_DATE",[req.user.gym_id,b.studentId]);
    const overlap=await c.query("SELECT id FROM memberships WHERE gym_id=$1 AND student_id=$2 AND status='active' AND daterange(starts_on,ends_on,'[]') && daterange($3::date,$4::date,'[]') LIMIT 1",[req.user.gym_id,b.studentId,b.startsOn,ends]);
    if(overlap.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'El alumno ya tiene una membresía activa que se superpone con esas fechas.'});}
    const price=b.price!==undefined?b.price:Number(plan?.price||0);
    const m=await c.query("INSERT INTO memberships(gym_id,student_id,plan_id,starts_on,ends_on,status,price,data) VALUES($1,$2,$3,$4,$5,'active',$6,$7) RETURNING *",[req.user.gym_id,b.studentId,b.planId||null,b.startsOn,ends,price,JSON.stringify({planName:plan?.name||null})]);
    let debt=null;if(b.createDebt&&price>0){const d=await c.query("INSERT INTO debts(gym_id,student_id,membership_id,amount,balance,description,status,due_date) VALUES($1,$2,$3,$4,$4,$5,'open',$6) RETURNING *",[req.user.gym_id,b.studentId,m.rows[0].id,price,b.description||`Membresía ${plan?.name||''}`.trim(),b.startsOn]);debt=d.rows[0];}
    await audit(c,req,'CREATE','membership',m.rows[0].id,{studentId:b.studentId,planId:b.planId||null,price,createdDebt:Boolean(debt)});
    await c.query('COMMIT');res.status(201).json({membership:m.rows[0],debt});
  }catch(e){await c.query('ROLLBACK');if(e.code==='23503')return res.status(400).json({error:'La relación con el alumno o plan no es válida.'});throw e;}finally{c.release();}
});
app.patch('/api/memberships/:id/cancel',auth,async(req,res)=>{
  if(!adminRoles.includes(req.user.role))return res.status(403).json({error:'Solo un administrador puede cancelar membresías.'});
  if(!uuid.safeParse(req.params.id).success)return res.status(400).json({error:'Identificador inválido.'});
  const b=z.object({reason:z.string().max(240).optional()}).default({}).parse(req.body||{});
  const c=await pool.connect();try{await c.query('BEGIN');const q=await c.query("UPDATE memberships SET status='cancelled',cancelled_at=now(),updated_at=now(),data=data || $3::jsonb WHERE gym_id=$1 AND id=$2 AND status='active' RETURNING *",[req.user.gym_id,req.params.id,JSON.stringify({cancelReason:b.reason||null,cancelledAt:new Date().toISOString()})]);if(!q.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Membresía activa no encontrada.'});}await audit(c,req,'CANCEL','membership',req.params.id,{reason:b.reason||null});await c.query('COMMIT');res.json(q.rows[0]);}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.get('/api/debts',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='d.gym_id=$1';
  if(req.user.role==='student'){if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});params.push(req.user.student_id);where+=' AND d.student_id=$2';}
  else if(req.query.studentId){if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador inválido.'});params.push(req.query.studentId);where+=` AND d.student_id=$${params.length}`;}
  if(req.query.status&&['open','paid','cancelled'].includes(req.query.status)){params.push(req.query.status);where+=` AND d.status=$${params.length}`;}
  const q=await pool.query(`SELECT d.*,s.full_name AS student_name,s.member_number FROM debts d JOIN students s ON s.gym_id=d.gym_id AND s.id=d.student_id WHERE ${where} ORDER BY d.created_at DESC LIMIT 500`,params);res.json({items:q.rows});
});
app.post('/api/debts',auth,async(req,res)=>{
  if(!writeRoles.includes(req.user.role))return res.status(403).json({error:'Acceso denegado.'});
  const b=z.object({studentId:uuid,amount:z.number().finite().positive(),description:z.string().min(2).max(240),dueDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict().parse(req.body);
  const c=await pool.connect();try{await c.query('BEGIN');const st=await c.query("SELECT id FROM students WHERE gym_id=$1 AND id=$2 AND deleted_at IS NULL FOR UPDATE",[req.user.gym_id,b.studentId]);if(!st.rowCount){await c.query('ROLLBACK');return res.status(404).json({error:'Alumno no encontrado.'});}
    const q=await c.query("INSERT INTO debts(gym_id,student_id,amount,balance,description,status,due_date) VALUES($1,$2,$3,$3,$4,'open',$5) RETURNING *",[req.user.gym_id,b.studentId,b.amount,b.description,b.dueDate||null]);await audit(c,req,'CREATE','debt',q.rows[0].id,{amount:b.amount});await c.query('COMMIT');res.status(201).json(q.rows[0]);
  }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
app.get('/api/payments',auth,async(req,res)=>{
  const params=[req.user.gym_id];let where='p.gym_id=$1';
  if(req.user.role==='student'){if(!req.user.student_id)return res.status(403).json({error:'La cuenta no está vinculada a un alumno.'});params.push(req.user.student_id);where+=' AND p.student_id=$2';}
  else if(req.query.studentId){if(!uuid.safeParse(req.query.studentId).success)return res.status(400).json({error:'Identificador inválido.'});params.push(req.query.studentId);where+=` AND p.student_id=$${params.length}`;}
  const q=await pool.query(`SELECT p.*,s.full_name AS student_name,s.member_number FROM payments p JOIN students s ON s.gym_id=p.gym_id AND s.id=p.student_id WHERE ${where} ORDER BY p.paid_at DESC LIMIT 500`,params);res.json({items:q.rows});
});

app.use('/api',(_req,res)=>res.status(404).json({error:'Endpoint no encontrado.'}));

app.use((err,_req,res,_next)=>{
  if(err?.name==='ZodError') return res.status(400).json({error:err.issues?.[0]?.message||'Datos inválidos.'});
  if(err?.type==='entity.parse.failed') return res.status(400).json({error:'El cuerpo JSON no es válido.'});
  if(err?.code==='23505') return res.status(409).json({error:'El registro ya existe o duplica un dato único.'});
  console.error(err);
  res.status(500).json({error:'Error interno.'});
});

if(require.main===module){
  const server=app.listen(PORT,()=>console.log(`GYM MANAGEMENT API escuchando en :${PORT}`));
  const shutdown=async()=>{server.close(async()=>{try{await pool.end();}finally{process.exit(0);}});};
  process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
}
module.exports={app,auth,permissionTarget,hasModulePermission};
