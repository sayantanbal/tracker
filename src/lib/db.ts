import mongoose from "mongoose";

const uri = process.env.TRACKER_MONGODB_URI || process.env.MONGODB_URI;

if (!uri) {
  throw new Error(
    "Set TRACKER_MONGODB_URI (or MONGODB_URI) in tracker/.env.local",
  );
}

const dbUri = uri;

mongoose.set("sanitizeFilter", true);

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalWithMongoose = globalThis as typeof globalThis & {
  trackerMongoose?: MongooseCache;
};

const cached = globalWithMongoose.trackerMongoose ?? {
  conn: null,
  promise: null,
};

if (!globalWithMongoose.trackerMongoose) {
  globalWithMongoose.trackerMongoose = cached;
}

export default async function connectDb(): Promise<typeof mongoose> {
  if (cached.conn && cached.conn.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose.connect(dbUri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      socketTimeoutMS: 30000,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}
