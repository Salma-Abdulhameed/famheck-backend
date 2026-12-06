import mongoose from "mongoose";
import { initLocalStore } from "./localStore.js";

let isMongoConnected = false;

export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    initLocalStore();
    isMongoConnected = false;
    return { mode: "local" };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    isMongoConnected = true;
    return { mode: "mongodb" };
  } catch (err) {
    console.warn("MongoDB connection unavailable, switching to local store:", err.message);
    initLocalStore();
    isMongoConnected = false;
    return { mode: "local" };
  }
}

export function isUsingMongo() {
  return isMongoConnected && mongoose.connection.readyState === 1;
}

export function createHybridModel(name, schema, defaults = {}, refs = {}) {
  const mongooseModel = mongoose.models[name] || mongoose.model(name, schema);
  let localModel = null;
  const getLocal = async () => {
    if (!localModel) {
      const { createLocalModel } = await import("./localStore.js");
      localModel = createLocalModel(name, defaults, refs);
    }
    return localModel;
  };

  return new Proxy(mongooseModel, {
    get(target, prop) {
      if (isUsingMongo()) {
        const value = target[prop];
        return typeof value === "function" ? value.bind(target) : value;
      }
      if (prop === "modelName") return name;
      return (...args) => {
        // Synchronous query builders need to return a chainable promise-like object
        if (["find", "findOne", "findById"].includes(String(prop))) {
          let innerPromise = null;
          const chain = {
            _ops: [],
            sort(s) { this._ops.push(["sort", s]); return this; },
            limit(l) { this._ops.push(["limit", l]); return this; },
            select(s) { this._ops.push(["select", s]); return this; },
            populate(p, s) { this._ops.push(["populate", p, s]); return this; },
            lean() { this._ops.push(["lean"]); return this; },
            async exec() {
              const lm = await getLocal();
              let q = lm[prop](...args);
              for (const [m, ...mArgs] of this._ops) {
                q = q[m](...mArgs);
              }
              return q.exec();
            },
            then(resolve, reject) {
              if (!innerPromise) innerPromise = this.exec();
              return innerPromise.then(resolve, reject);
            },
          };
          return chain;
        }
        return getLocal().then((lm) => lm[prop](...args));
      };
    },
  });
}
