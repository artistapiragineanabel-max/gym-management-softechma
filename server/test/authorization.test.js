'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { permissionTarget, hasModulePermission } = require('../src/authorization');

test('maps API resources to their business modules', () => {
  assert.equal(permissionTarget({path:'/api/resources/students'}), 'students');
  assert.equal(permissionTarget({path:'/api/resources/attendances/123'}), 'access');
  assert.equal(permissionTarget({path:'/api/cash/current'}), 'cash');
  assert.equal(permissionTarget({path:'/api/routines'}), 'routines');
});

test('owner and admin have full module access', () => {
  assert.equal(hasModulePermission({role:'owner',permissions:[]}, 'cash', 'write'), true);
  assert.equal(hasModulePermission({role:'admin',permissions:[]}, 'users', 'read'), true);
});

test('employees can use legacy module grants and granular grants', () => {
  assert.equal(hasModulePermission({role:'employee',permissions:['students']}, 'students', 'write'), true);
  assert.equal(hasModulePermission({role:'employee',permissions:['cash:read']}, 'cash', 'read'), true);
  assert.equal(hasModulePermission({role:'employee',permissions:['cash:read']}, 'cash', 'write'), false);
  assert.equal(hasModulePermission({role:'employee',permissions:[]}, 'users', 'read'), false);
});

test('students can only read their own-data modules, never cash or administration', () => {
  const student = {role:'student',permissions:[]};
  assert.equal(hasModulePermission(student, 'payments', 'read'), true);
  assert.equal(hasModulePermission(student, 'cash', 'read'), false);
  assert.equal(hasModulePermission(student, 'users', 'read'), false);
  assert.equal(hasModulePermission(student, 'payments', 'write'), false);
});

test('maps every protected operational area to a permission module', () => {
  const cases = [
    ['/api/dashboard/summary', 'dashboard'],
    ['/api/reports/financial', 'reports'],
    ['/api/users', 'users'],
    ['/api/settings/gym', 'settings'],
    ['/api/notifications', 'notifications'],
    ['/api/cash/current', 'cash'],
    ['/api/payments', 'payments'],
    ['/api/memberships', 'memberships'],
    ['/api/debts', 'debts'],
    ['/api/attendance/entry', 'access'],
    ['/api/routines', 'routines'],
    ['/api/nutrition-plans', 'nutrition'],
    ['/api/progress', 'progress']
  ];
  for (const [path, expected] of cases) assert.equal(permissionTarget({ path }), expected, path);
});

test('granular write permission also grants read permission', () => {
  const employee = { role: 'employee', permissions: ['students:write'] };
  assert.equal(hasModulePermission(employee, 'students', 'read'), true);
  assert.equal(hasModulePermission(employee, 'students', 'write'), true);
  assert.equal(hasModulePermission(employee, 'plans', 'read'), false);
});

test('instructors and employees do not inherit administrative access', () => {
  for (const role of ['employee', 'instructor']) {
    const user = { role, permissions: [] };
    assert.equal(hasModulePermission(user, 'users', 'read'), false);
    assert.equal(hasModulePermission(user, 'audit', 'read'), false);
  }
});
