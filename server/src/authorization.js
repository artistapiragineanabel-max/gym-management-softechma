'use strict';

function permissionTarget(req){
  const p=req.path;
  if(p.startsWith('/api/dashboard')) return 'dashboard';
  if(p.startsWith('/api/reports')) return 'reports';
  if(p.startsWith('/api/audit')) return 'audit';
  if(p.startsWith('/api/users')) return 'users';
  if(p.startsWith('/api/settings')) return 'settings';
  if(p.startsWith('/api/notifications')) return 'notifications';
  if(p.startsWith('/api/license')) return 'settings';
  if(p.startsWith('/api/cash')) return 'cash';
  if(p.startsWith('/api/payments')) return 'payments';
  if(p.startsWith('/api/memberships')) return 'memberships';
  if(p.startsWith('/api/debts')) return 'debts';
  if(p.startsWith('/api/attendance')) return 'access';
  if(p.startsWith('/api/routines')) return 'routines';
  if(p.startsWith('/api/nutrition-plans')) return 'nutrition';
  if(p.startsWith('/api/progress')) return 'progress';
  if(p.startsWith('/api/resources/')){
    const resource=p.split('/')[3];
    return ({students:'students',instructors:'instructors',plans:'plans',memberships:'memberships',payments:'payments',attendances:'access',routines:'routines',nutrition:'nutrition',progress:'progress',debts:'debts',cashSessions:'cash',cashMovements:'cash'})[resource]||null;
  }
  return null;
}
function hasModulePermission(user,module,action){
  if(['owner','admin'].includes(user.role)) return true;
  if(user.role==='student') return action==='read' && ['dashboard','students','memberships','payments','routines','nutrition','progress','debts','notifications'].includes(module);
  const permissions=user.permissions;
  if(Array.isArray(permissions)){
    return permissions.includes('*') || permissions.includes(module) || permissions.includes(`${module}:*`) ||
      permissions.includes(`${module}:${action}`) || permissions.includes(`${module}.${action}`) ||
      (action === 'read' && (permissions.includes(`${module}:write`) || permissions.includes(`${module}.write`)));
  }
  if(permissions && typeof permissions==='object'){
    const value=permissions[module];
    if(value===true || value==='*') return true;
    if(Array.isArray(value)) return value.includes('*') || value.includes(action);
    if(value && typeof value==='object') return value[action]===true || (action==='read'&&value.write===true);
  }
  return false;
}
module.exports={permissionTarget,hasModulePermission};
