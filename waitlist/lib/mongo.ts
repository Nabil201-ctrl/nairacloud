import { MongoClient, type Db, type Collection } from "mongodb";

export type WaitlistDoc = {
  email: string;
  name?: string;
  source: string;
  userAgent?: string;
  createdAt: Date;
};

declare global {
  // eslint-disable-next-line no-var
  var __waitlistMongo: { client: MongoClient; db: Db } | undefined;
}

async function getDb(): Promise<Db> {
  const uri = process.env.DATABASE_URL;
  if (!uri) {
    throw new Error("DATABASE_URL is not configured");
  }

  if (global.__waitlistMongo) {
    return global.__waitlistMongo.db;
  }

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db();
  global.__waitlistMongo = { client, db };
  return db;
}

export async function getWaitlistCollection(): Promise<Collection<WaitlistDoc>> {
  const db = await getDb();
  const col = db.collection<WaitlistDoc>("marketing_waitlist");
  await col.createIndex({ email: 1 }, { unique: true });
  return col;
}

export async function getWaitlistCount(): Promise<number> {
  try {
    const col = await getWaitlistCollection();
    return col.countDocuments();
  } catch {
    return 0;
  }
}
