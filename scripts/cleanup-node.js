#!/usr/bin/env node
/**
 * Hard-delete a node and everything the control plane knows about it.
 *
 * Usage: node scripts/cleanup-node.js <nodeId|nodeName>
 *
 * Removes:
 *   - instances on the node (hard delete)
 *   - agent jobs for those instances
 *   - usage metrics for those instances
 *   - subscriptions / payments for those instances
 *   - the node itself
 *
 * This is an admin-only, manual operation. It does NOT touch the live
 * container on the host — if the node agent is still running, stop it
 * separately before calling this.
 */
import { readFileSync } from 'fs';
import { MongoClient, ObjectId } from 'mongodb';

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error('Usage: node scripts/cleanup-node.js <nodeId|nodeName>');
  process.exit(2);
}
const target = args[0];

const raw = readFileSync(new URL('../backend/.env', import.meta.url), 'utf8');
const env: Record<string, string> = {};
for (const line of raw.split('\n')) {
  const idx = line.indexOf('=');
  if (idx < 0 || line.startsWith('#')) continue;
  env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
}

const m = new MongoClient(env.DATABASE_URL);
await m.connect();
const db = m.db();

// Resolve by _id (ObjectId) or by name.
let node = await db.collection('nodes').findOne({ _id: new ObjectId(target) });
if (!node) {
  node = await db.collection('nodes').findOne({ name: target });
}
if (!node) {
  console.error(`Node "${target}" not found`);
  await m.close();
  process.exit(1);
}
const nodeId = String(node._id);
console.log(`Deleting node: ${node.name} (${nodeId}) status=${node.status}`);

// 1. Instances on this node
const instances = await db.collection('instances').find({ nodeId }).toArray();
const instanceIds = instances.map((i: any) => i.id).filter(Boolean);
console.log(`  instances: ${instances.length}`);
for (const i of instances) {
  console.log(`    - ${i.hostname} (${i.status})`);
}

// 2. Agent jobs for those instances
const jobs = await db.collection('agentjobs').deleteMany({
  instanceId: { $in: instanceIds },
});
console.log(`  agent jobs deleted: ${jobs.deletedCount}`);

// 3. Usage metrics for those instances
const metrics = await db.collection('usagemetrics').deleteMany({
  instanceId: { $in: instanceIds },
});
console.log(`  usage metrics deleted: ${metrics.deletedCount}`);

// 4. Subscriptions for those instances
const subs = await db.collection('subscriptions').updateMany(
  { instanceId: { $in: instanceIds } },
  { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
);
console.log(`  subscriptions cancelled: ${subs.modifiedCount}`);

// 5. Payments for those instances
const pays = await db.collection('payments').updateMany(
  { instanceId: { $in: instanceIds } },
  { $set: { status: 'CANCELLED', cancelledAt: new Date() } },
);
console.log(`  payments cancelled: ${pays.modifiedCount}`);

// 6. Hard-delete the instances
const instDel = await db.collection('instances').deleteMany({ nodeId });
console.log(`  instances deleted: ${instDel.deletedCount}`);

// 7. Delete the node
const nodeDel = await db.collection('nodes').deleteOne({ _id: node._id });
console.log(`  node deleted: ${nodeDel.deletedCount}`);

// Verify
const remaining = await db.collection('nodes').find({}).toArray();
console.log(`\nRemaining nodes: ${remaining.length}`);
for (const n of remaining) console.log(`  - ${n.name} (${n.status})`);
await m.close();