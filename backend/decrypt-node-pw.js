require('dotenv').config({quiet:true});
const { createDecipheriv, createHash } = require('crypto');
const { MongoClient } = require('mongodb');
(async () => {
  const c = new MongoClient(process.env.DATABASE_URL);
  await c.connect();
  const n = await c.db().collection('Node').findOne({}, { projection: { ip:1, hostname:1, sshPasswordEnc:1, sshPort:1 } });
  if (!n?.sshPasswordEnc) { console.log('NO_PW'); process.exit(1); }
  const key = createHash('sha256').update(process.env.ONBOARD_ENC_KEY||'').digest();
  const [v, ivB64, dataB64] = n.sshPasswordEnc.split('.');
  const iv = Buffer.from(ivB64,'base64'); const data = Buffer.from(dataB64,'base64');
  const d = createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(data.subarray(0,16));
  process.stdout.write(Buffer.concat([d.update(data.subarray(16)), d.final()]).toString('utf8'));
  await c.close();
})().catch(e => { console.error(e.message); process.exit(1); });
