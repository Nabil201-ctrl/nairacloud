const { MongoClient } = require('mongodb');
const argon2 = require('argon2');

const uri = "mongodb+srv://Nabil:Simple.dev@nairacloud.wpmdudn.mongodb.net/nairacloud?appName=Nairacloud";

function randomToken(len) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  const bytes = new Uint8Array(len);
  require('crypto').getRandomValues(bytes);
  for (let i = 0; i < len; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

async function run() {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db('nairacloud');
    const users = db.collection('User');
    const apiKeys = db.collection('ApiKey');
    
    const user = await users.findOne({ email: 'support@nairacloud.xyz' });
    if (!user) {
      console.log('User not found');
      return;
    }
    
    const raw = 'nc_live_' + randomToken(16);
    const hashedKey = await argon2.hash(raw);
    const prefix = raw.slice(0, 12);
    
    const row = await apiKeys.insertOne({ 
      userId: user._id.toString(), 
      name: 'admin-cli', 
      prefix, 
      hashedKey,
      createdAt: new Date(),
      revokedAt: null
    });
    
    console.log('API Key created:', raw);
    console.log('Key ID:', row.insertedId);
  } finally {
    await client.close();
  }
}

run().catch(console.error);
