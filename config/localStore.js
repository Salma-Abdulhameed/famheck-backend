import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const DB_FILE = path.join(DATA_DIR, "sahulat-db.json");

let store = {
  collections: {},
  counters: {},
};

let initialized = false;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function initLocalStore() {
  if (initialized) return;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        store = {
          collections: parsed.collections || {},
          counters: parsed.counters || {},
        };
      }
    } catch {
      store = { collections: {}, counters: {} };
    }
  }
  initialized = true;
}

function persist() {
  ensureDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), "utf8");
}

function getCollection(name) {
  initLocalStore();
  if (!store.collections[name]) {
    store.collections[name] = [];
  }
  return store.collections[name];
}

export function getNextSequence(key) {
  initLocalStore();
  store.counters[key] = (store.counters[key] || 0) + 1;
  persist();
  return store.counters[key];
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getNestedValue(obj, pathStr) {
  return pathStr.split(".").reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

function normalizeId(val) {
  if (val == null) return val;
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

function matchesFilter(doc, filter = {}) {
  for (const [key, cond] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === "$and" && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const val = getNestedValue(doc, key);
    if (cond instanceof RegExp) {
      if (!cond.test(String(val || ""))) return false;
      continue;
    }
    if (cond !== null && typeof cond === "object" && !Array.isArray(cond) && !(cond instanceof Date)) {
      if ("$in" in cond) {
        const arr = cond.$in.map(normalizeId);
        if (Array.isArray(val)) {
          if (!val.some((v) => arr.includes(normalizeId(v)))) return false;
        } else if (!arr.includes(normalizeId(val))) {
          return false;
        }
      }
      if ("$ne" in cond && normalizeId(val) === normalizeId(cond.$ne)) return false;
      if ("$gt" in cond && !(new Date(val) > new Date(cond.$gt) || Number(val) > Number(cond.$gt))) {
        if (!(val > cond.$gt)) return false;
      }
      if ("$gte" in cond && !(new Date(val) >= new Date(cond.$gte) || val >= cond.$gte)) return false;
      if ("$lt" in cond && !(new Date(val) < new Date(cond.$lt) || val < cond.$lt)) return false;
      if ("$lte" in cond && !(new Date(val) <= new Date(cond.$lte) || val <= cond.$lte)) return false;
      if ("$regex" in cond) {
        const flags = cond.$options || "";
        const re = new RegExp(cond.$regex, flags);
        if (!re.test(String(val || ""))) return false;
      }
      continue;
    }
    if (Array.isArray(val)) {
      if (!val.map(normalizeId).includes(normalizeId(cond))) return false;
    } else if (normalizeId(val) !== normalizeId(cond)) {
      return false;
    }
  }
  return true;
}

const modelRegistry = new Map();

class LocalQuery {
  constructor(collectionName, filter, single = false) {
    this.collectionName = collectionName;
    this.filter = filter;
    this.single = single;
    this._sort = null;
    this._limit = null;
    this._select = null;
    this._populates = [];
    this._lean = false;
  }

  sort(spec) {
    this._sort = spec;
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  select(spec) {
    this._select = spec;
    return this;
  }

  populate(pathArg, selectArg) {
    if (typeof pathArg === "string") {
      this._populates.push({ path: pathArg, select: selectArg });
    } else if (pathArg && typeof pathArg === "object") {
      this._populates.push(pathArg);
    }
    return this;
  }

  lean() {
    this._lean = true;
    return this;
  }

  async exec() {
    const rows = getCollection(this.collectionName).filter((d) => matchesFilter(d, this.filter));
    let cloned = rows.map((d) => deepClone(d));

    if (this._sort) {
      const entries = Object.entries(this._sort);
      cloned.sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = getNestedValue(a, field);
          const bv = getNestedValue(b, field);
          if (av === bv) continue;
          const cmp = av > bv ? 1 : -1;
          return dir === -1 || dir === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    }

    if (this._limit != null) {
      cloned = cloned.slice(0, this._limit);
    }

    if (this.single) {
      let item = cloned[0] || null;
      if (!item) return null;
      item = await this._applyPopulate(item);
      item = this._applySelect(item);
      return this._lean ? item : wrapDoc(this.collectionName, item);
    }

    const results = [];
    for (let item of cloned) {
      item = await this._applyPopulate(item);
      item = this._applySelect(item);
      results.push(this._lean ? item : wrapDoc(this.collectionName, item));
    }
    return results;
  }

  async _applyPopulate(doc) {
    const modelMeta = modelRegistry.get(this.collectionName);
    for (const pop of this._populates) {
      const refId = doc[pop.path];
      if (!refId) continue;
      const targetModel = modelMeta?.refs?.[pop.path];
      if (!targetModel) continue;
      const targetRows = getCollection(targetModel);
      const found = targetRows.find((r) => String(r._id) === String(refId));
      if (found) {
        let popDoc = deepClone(found);
        if (pop.select) {
          popDoc = applyFieldSelect(popDoc, pop.select);
        }
        doc[pop.path] = popDoc;
      }
    }
    return doc;
  }

  _applySelect(doc) {
    if (!this._select) return doc;
    return applyFieldSelect(doc, this._select);
  }

  then(resolve, reject) {
    return this.exec().then(resolve, reject);
  }
}

function applyFieldSelect(doc, selectStr) {
  if (!selectStr || typeof selectStr !== "string") return doc;
  const parts = selectStr.trim().split(/\s+/);
  const exclusions = parts.filter((p) => p.startsWith("-")).map((p) => p.slice(1));
  const inclusions = parts.filter((p) => !p.startsWith("-"));

  if (exclusions.length > 0 && inclusions.length === 0) {
    const copy = { ...doc };
    for (const ex of exclusions) {
      delete copy[ex];
    }
    return copy;
  }
  if (inclusions.length > 0) {
    const copy = { _id: doc._id };
    for (const inc of inclusions) {
      if (inc in doc) copy[inc] = doc[inc];
    }
    return copy;
  }
  return doc;
}

function wrapDoc(collectionName, rawDoc) {
  const modelMeta = modelRegistry.get(collectionName);
  const doc = { ...rawDoc };
  Object.defineProperty(doc, "save", {
    enumerable: false,
    configurable: true,
    value: async function save() {
      const col = getCollection(collectionName);
      this.updatedAt = new Date().toISOString();
      const idx = col.findIndex((item) => String(item._id) === String(this._id));
      const toStore = sanitizeRefsForStore(this, modelMeta?.refs);
      if (idx >= 0) {
        col[idx] = deepClone(toStore);
      } else {
        col.push(deepClone(toStore));
      }
      persist();
      return this;
    },
  });
  Object.defineProperty(doc, "toObject", {
    enumerable: false,
    configurable: true,
    value: function toObject() {
      return deepClone(this);
    },
  });
  return doc;
}

function sanitizeRefsForStore(obj, refs = {}) {
  const copy = deepClone(obj);
  for (const field of Object.keys(refs)) {
    if (copy[field] && typeof copy[field] === "object" && copy[field]._id) {
      copy[field] = String(copy[field]._id);
    }
  }
  return copy;
}

export function createLocalModel(collectionName, defaults = {}, refs = {}) {
  modelRegistry.set(collectionName, { defaults, refs });

  return {
    modelName: collectionName,
    find(filter = {}) {
      return new LocalQuery(collectionName, filter, false);
    },
    findOne(filter = {}) {
      return new LocalQuery(collectionName, filter, true);
    },
    findById(id) {
      if (!id) return new LocalQuery(collectionName, { _id: "__none__" }, true);
      return new LocalQuery(collectionName, { _id: String(id) }, true);
    },
    async create(payload) {
      const col = getCollection(collectionName);
      const now = new Date().toISOString();
      const base = typeof defaults === "function" ? defaults() : deepClone(defaults);
      const newDoc = {
        ...base,
        ...deepClone(payload),
        _id: payload._id ? String(payload._id) : crypto.randomUUID().replace(/-/g, "").slice(0, 24),
        createdAt: payload.createdAt || now,
        updatedAt: now,
      };
      col.push(newDoc);
      persist();
      return wrapDoc(collectionName, deepClone(newDoc));
    },
    async findByIdAndUpdate(id, update, options = {}) {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => String(d._id) === String(id));
      if (idx < 0) return null;
      const current = deepClone(col[idx]);
      applyUpdateObject(current, update);
      current.updatedAt = new Date().toISOString();
      col[idx] = current;
      persist();
      return wrapDoc(collectionName, deepClone(options.new ? current : col[idx]));
    },
    async findOneAndUpdate(filter, update, options = {}) {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => matchesFilter(d, filter));
      if (idx < 0) return null;
      const current = deepClone(col[idx]);
      applyUpdateObject(current, update);
      current.updatedAt = new Date().toISOString();
      col[idx] = current;
      persist();
      return wrapDoc(collectionName, deepClone(options.new ? current : col[idx]));
    },
    async updateMany(filter, update) {
      const col = getCollection(collectionName);
      let modified = 0;
      for (let i = 0; i < col.length; i++) {
        if (matchesFilter(col[i], filter)) {
          applyUpdateObject(col[i], update);
          col[i].updatedAt = new Date().toISOString();
          modified++;
        }
      }
      persist();
      return { modifiedCount: modified };
    },
    async deleteOne(filter) {
      const col = getCollection(collectionName);
      const idx = col.findIndex((d) => matchesFilter(d, filter));
      if (idx >= 0) {
        col.splice(idx, 1);
        persist();
        return { deletedCount: 1 };
      }
      return { deletedCount: 0 };
    },
    async countDocuments(filter = {}) {
      const col = getCollection(collectionName);
      return col.filter((d) => matchesFilter(d, filter)).length;
    },
  };
}

function applyUpdateObject(doc, update) {
  if (!update || typeof update !== "object") return;
  if (update.$set) {
    Object.assign(doc, update.$set);
  }
  if (update.$inc) {
    for (const [k, v] of Object.entries(update.$inc)) {
      doc[k] = (Number(doc[k]) || 0) + Number(v);
    }
  }
  if (update.$push) {
    for (const [k, v] of Object.entries(update.$push)) {
      if (!Array.isArray(doc[k])) doc[k] = [];
      doc[k].push(v);
    }
  }
  for (const [k, v] of Object.entries(update)) {
    if (!k.startsWith("$")) {
      doc[k] = v;
    }
  }
}
