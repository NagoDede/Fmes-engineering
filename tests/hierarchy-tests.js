'use strict';

const assert = require('node:assert/strict');
const { SE, analysis, commit } = require('./load-model');

module.exports = (test) => {
  test('Create top-level function and suffix-based subfunction', () => {
    const value = analysis();
    const parent = SE.model.Functions.create(value, { id: 'EF-001', title: 'Fuel Supply' });
    const child = SE.model.Functions.createSubfunction(value, parent.key, '02', { title: 'Fuel Shutoff' });
    assert.equal(child.id, 'EF-001.02');
    assert.equal(child.parentKey, parent.key);
    assert.notEqual(child.key, parent.key);
  });

  test('Equipment hierarchy supports arbitrary recursive depth', () => {
    const value = analysis();
    const root = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Root' });
    const child = SE.model.Equipment.createSubEquipment(value, root.key, '01', { title: 'Child' });
    const grandchild = SE.model.Equipment.createSubEquipment(value, child.key, '01', { title: 'Grandchild' });
    const greatGrandchild = SE.model.Equipment.createSubEquipment(value, grandchild.key, '01', { title: 'Great grandchild' });
    assert.equal(greatGrandchild.id, 'EQ-001.01.01.01');
    assert.deepEqual(SE.services.Hierarchy.descendantKeys(value.equipment, root.key, false), [child.key, grandchild.key, greatGrandchild.key]);
  });

  test('Circular function and equipment parent relationships are prevented', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Parent' });
    const child = SE.model.Functions.createSubfunction(value, fn.key, '01', { title: 'Child' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
    const sub = SE.model.Equipment.createSubEquipment(value, equipment.key, '01', { title: 'Child' });
    assert.throws(() => SE.model.Functions.update(value, fn.key, { parentKey: child.key }), /Circular/);
    assert.throws(() => SE.model.Equipment.update(value, equipment.key, { parentKey: sub.key }), /Circular/);
    assert.throws(() => SE.model.Functions.update(value, fn.key, { parentKey: fn.key }), /Circular|own parent/);
  });

  test('Moving a function preserves immutable key and engineering ID', () => {
    const value = analysis();
    const first = SE.model.Functions.create(value, { id: 'EF-001', title: 'First' });
    const second = SE.model.Functions.create(value, { id: 'EF-002', title: 'Second' });
    const child = SE.model.Functions.createSubfunction(value, first.key, '01', { title: 'Child' });
    const key = child.key;
    SE.model.Functions.update(value, child.key, { parentKey: second.key });
    assert.equal(child.key, key);
    assert.equal(child.id, 'EF-001.01');
    assert.equal(child.parentKey, second.key);
  });

  test('Function and equipment attachments are many-to-many and editable from either side', () => {
    const value = analysis();
    const fn1 = SE.model.Functions.create(value, { id: 'EF-001', title: 'One' });
    const fn2 = SE.model.Functions.create(value, { id: 'EF-002', title: 'Two' });
    const eq1 = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'One' });
    const eq2 = SE.model.Equipment.create(value, { id: 'EQ-002', title: 'Two' });
    SE.model.Relationships.attachFunctionEquipment(value, fn1.key, eq1.key);
    SE.model.Relationships.attachFunctionEquipment(value, fn1.key, eq2.key);
    SE.model.Relationships.attachFunctionEquipment(value, fn2.key, eq1.key);
    assert.equal(SE.model.Relationships.equipmentForFunction(value, fn1.key).length, 2);
    assert.equal(SE.model.Relationships.functionsForEquipment(value, eq1.key).length, 2);
    SE.model.Relationships.detachFunctionEquipment(value, fn1.key, eq1.key);
    assert.equal(SE.model.Relationships.equipmentForFunction(value, fn1.key).length, 1);
    assert.equal(SE.model.Relationships.functionsForEquipment(value, eq1.key).length, 1);
    assert.equal(value.functions.length, 2);
    assert.equal(value.equipment.length, 2);
  });

  test('Tree references reuse records instead of duplicating engineering objects', () => {
    const value = analysis();
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Shared' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Shared' });
    SE.model.Relationships.attachFunctionEquipment(value, fn.key, equipment.key);
    SE.model.Relationships.attachFunctionEquipment(value, fn.key, equipment.key);
    assert.equal(value.functionEquipmentLinks.length, 1);
    assert.equal(value.functions.length, 1);
    assert.equal(value.equipment.length, 1);
    assert.equal(SE.model.Relationships.equipmentForFunction(value, fn.key)[0].key, equipment.key);
  });

  test('Function inactivation cascades to descendants and relationships but not equipment', () => {
    const value = analysis();
    const parent = SE.model.Functions.create(value, { id: 'EF-001', title: 'Parent' });
    const child = SE.model.Functions.createSubfunction(value, parent.key, '01', { title: 'Child' });
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    SE.model.Relationships.attachFunctionEquipment(value, child.key, equipment.key);
    SE.services.Lifecycle.inactivate(value, 'function', parent.key);
    assert.equal(parent.status, 'inactive');
    assert.equal(child.status, 'inactive');
    assert.equal(equipment.status, 'active');
    assert.equal(value.functionEquipmentLinks[0].status, 'inactive');
  });

  test('Equipment inactivation cascades to sub-equipment, owned failure modes, and relationships', () => {
    const value = analysis();
    const parent = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Parent' });
    const child = SE.model.Equipment.createSubEquipment(value, parent.key, '01', { title: 'Child' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: child.key, title: 'Stuck' });
    const fn = SE.model.Functions.create(value, { id: 'EF-001', title: 'Function' });
    SE.model.Relationships.attachFunctionEquipment(value, fn.key, child.key);
    SE.services.Lifecycle.inactivate(value, 'equipment', parent.key);
    assert.equal(parent.status, 'inactive');
    assert.equal(child.status, 'inactive');
    assert.equal(failureMode.status, 'inactive');
    assert.equal(value.functionEquipmentLinks[0].status, 'inactive');
    assert.equal(fn.status, 'active');
  });

  test('Selective equipment reactivation does not automatically restore every historical failure mode', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const first = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'First' });
    const second = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Second' });
    SE.services.Lifecycle.inactivate(value, 'equipment', equipment.key);
    const preview = SE.services.Lifecycle.reactivationImpact(value, 'equipment', equipment.key);
    assert.ok(preview.some((entry) => entry.recordKey === first.key));
    SE.services.Lifecycle.reactivate(value, 'equipment', equipment.key, [equipment.key]);
    assert.equal(equipment.status, 'active');
    assert.equal(first.status, 'inactive');
    assert.equal(second.status, 'inactive');
  });

  test('Failure-mode reactivation can be selected after equipment is active', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    const failureMode = SE.model.FailureModes.create(value, { equipmentKey: equipment.key, title: 'Stuck' });
    SE.services.Lifecycle.inactivate(value, 'equipment', equipment.key);
    SE.services.Lifecycle.reactivate(value, 'equipment', equipment.key, [equipment.key, failureMode.key]);
    assert.equal(equipment.status, 'active');
    assert.equal(failureMode.status, 'active');
  });

  test('Invalid reactivation selection is rejected', () => {
    const value = analysis();
    const equipment = SE.model.Equipment.create(value, { id: 'EQ-001', title: 'Equipment' });
    SE.services.Lifecycle.inactivate(value, 'equipment', equipment.key);
    assert.throws(() => SE.services.Lifecycle.reactivate(value, 'equipment', equipment.key, ['not-a-candidate']), /Invalid reactivation/);
  });

  test('Atomic rollback leaves no partial hierarchy after a failed transaction', () => {
    const value = analysis();
    assert.throws(() => commit(value, 'BrokenHierarchy', (draft) => {
      SE.model.Functions.create(draft, { id: 'EF-001', title: 'Should roll back' });
      SE.model.Equipment.create(draft, { id: 'EQ-001', title: 'One' });
      SE.model.Equipment.create(draft, { id: 'EQ-001', title: 'Duplicate' });
    }), /already exists/);
    const current = SE.State.getAnalysis(value.key);
    assert.equal(current.functions.length, 0);
    assert.equal(current.equipment.length, 0);
  });
};
