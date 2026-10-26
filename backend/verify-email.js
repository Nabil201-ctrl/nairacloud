const { MongoClient } = require('mongodb');

const uri = "mongodb+srv://Nabil:Simple.dev@nairacloud.wpmdudn.mongodb.net/nairacloud?appName=Nairacloud";

async function run() {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db('nairacloud');
    const users = db.collection('User');
    
    const result = await users.updateOne(
      { email: 'support@nairacloud.xyz' },
      { 
        $set: { 
          emailVerifiedAt: new Date(),
          status: 'ACTIVE',
          lastLoginAt: new Date(),
        } 
      }
    );
    
    console.log('Updated:', result.modifiedCount);
    
    const user = await users.findOne({ email: 'support@nairacloud.xyz' });
    console.log('User:', JSON.stringify(user, null, 2));
  } finally {
    await client.close();
  }
}

run().catch(console.error);
