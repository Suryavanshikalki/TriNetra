// Appwrite server-side client (Phase 2) — plain REST via fetch, no SDK
// dependency. The API key stays on the server only; it is never sent to
// the web/app client.
//
// Required env (names only in .env.example, values in server env /
// GitHub Secrets):
//   APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY
//   APPWRITE_DATABASE_ID, APPWRITE_USERS_COLLECTION_ID (profile docs)
//
// If config is missing, every call fails with a clear
// 'appwrite-not-configured' error listing the missing NAMES.
// There is no fake success path anywhere in this file.

export class AppwriteConfigError extends Error {
  constructor(missing) {
    super(`Appwrite not configured; missing env: ${missing.join(', ')}`);
    this.code = 'appwrite-not-configured';
    this.missing = missing;
  }
}

export class AppwriteApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Appwrite request failed (${status})`);
    this.code = 'appwrite-api-error';
    this.status = status;
    this.type = body?.type || null;
  }
}

const AUTH_ENV = ['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY'];
const PROFILE_ENV = [...AUTH_ENV, 'APPWRITE_DATABASE_ID', 'APPWRITE_USERS_COLLECTION_ID'];

export function missingEnv(env, names) {
  return names.filter((name) => !env?.[name] || String(env[name]).trim() === '');
}

export function createAppwriteClient({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch implementation required (Node >= 18 provides global fetch)');
  }

  const endpoint = () => String(env.APPWRITE_ENDPOINT).replace(/\/+$/, '');

  async function request(path, { method = 'GET', body, sessionSecret, apiKey = true } = {}) {
    const headers = {
      'content-type': 'application/json',
      'x-appwrite-project': env.APPWRITE_PROJECT_ID,
    };
    if (apiKey && env.APPWRITE_API_KEY) headers['x-appwrite-key'] = env.APPWRITE_API_KEY;
    if (sessionSecret) headers['x-appwrite-session'] = sessionSecret;

    const res = await fetchImpl(`${endpoint()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new AppwriteApiError(res.status, data);
    return data;
  }

  function requireAuthConfig() {
    const missing = missingEnv(env, AUTH_ENV);
    if (missing.length) throw new AppwriteConfigError(missing);
  }
  function requireProfileConfig() {
    const missing = missingEnv(env, PROFILE_ENV);
    if (missing.length) throw new AppwriteConfigError(missing);
  }

  return {
    isAuthConfigured: () => missingEnv(env, AUTH_ENV).length === 0,
    isProfileConfigured: () => missingEnv(env, PROFILE_ENV).length === 0,

    // Password goes straight to Appwrite; this backend never stores it.
    async register({ email, password, name }) {
      requireAuthConfig();
      return request('/v1/account', {
        method: 'POST',
        body: { userId: 'unique()', email, password, name },
      });
    },

    async login({ email, password }) {
      requireAuthConfig();
      return request('/v1/account/sessions/email', {
        method: 'POST',
        body: { email, password },
      });
    },

    // Verify a session secret with Appwrite and return the real user.
    // emailVerification in the response is what owner identification
    // trusts — never a client-typed email.
    async me(sessionSecret) {
      requireAuthConfig();
      return request('/v1/account', { sessionSecret, apiKey: false });
    },

    async logout(sessionSecret) {
      requireAuthConfig();
      return request('/v1/account/sessions/current', {
        method: 'DELETE',
        sessionSecret,
        apiKey: false,
      });
    },

    profileDocPath(userId) {
      return `/v1/databases/${encodeURIComponent(env.APPWRITE_DATABASE_ID)}` +
        `/collections/${encodeURIComponent(env.APPWRITE_USERS_COLLECTION_ID)}` +
        `/documents/${encodeURIComponent(userId)}`;
    },

    async getProfile(userId) {
      requireProfileConfig();
      try {
        return await request(this.profileDocPath(userId));
      } catch (err) {
        if (err instanceof AppwriteApiError && err.status === 404) return null;
        throw err;
      }
    },

    async upsertProfile(userId, data) {
      requireProfileConfig();
      const existing = await this.getProfile(userId);
      if (existing) {
        return request(this.profileDocPath(userId), { method: 'PATCH', body: { data } });
      }
      const collectionPath = `/v1/databases/${encodeURIComponent(env.APPWRITE_DATABASE_ID)}` +
        `/collections/${encodeURIComponent(env.APPWRITE_USERS_COLLECTION_ID)}/documents`;
      return request(collectionPath, {
        method: 'POST',
        body: { documentId: userId, data: { userId, ...data } },
      });
    },

    // ---- Phase 3: generic collection documents -------------------------
    // Each social collection has its own env NAME (see .env.example).
    // Missing env = AppwriteConfigError (503), never fake success.
    collectionEnvNames: {
      posts: 'APPWRITE_POSTS_COLLECTION_ID',
      comments: 'APPWRITE_COMMENTS_COLLECTION_ID',
      reactions: 'APPWRITE_REACTIONS_COLLECTION_ID',
      stories: 'APPWRITE_STORIES_COLLECTION_ID',
      products: 'APPWRITE_PRODUCTS_COLLECTION_ID',
      groups: 'APPWRITE_GROUPS_COLLECTION_ID',
      complaints: 'APPWRITE_COMPLAINTS_COLLECTION_ID',
      // Phase 4
      connections: 'APPWRITE_CONNECTIONS_COLLECTION_ID',
      conversations: 'APPWRITE_CONVERSATIONS_COLLECTION_ID',
      messages: 'APPWRITE_MESSAGES_COLLECTION_ID',
      chatSettings: 'APPWRITE_CHAT_SETTINGS_COLLECTION_ID',
      wallet: 'APPWRITE_WALLET_COLLECTION_ID',
      payments: 'APPWRITE_PAYMENTS_COLLECTION_ID',
      aiUsage: 'APPWRITE_AI_USAGE_COLLECTION_ID',
      alerts: 'APPWRITE_ALERTS_COLLECTION_ID',
      // Phase 5
      userSettings: 'APPWRITE_USER_SETTINGS_COLLECTION_ID',
    },

    isCollectionConfigured(name) {
      const envName = this.collectionEnvNames[name];
      return Boolean(envName) &&
        missingEnv(env, [...AUTH_ENV, 'APPWRITE_DATABASE_ID', envName]).length === 0;
    },

    collectionPath(name, documentId) {
      const envName = this.collectionEnvNames[name];
      if (!envName) throw new Error(`unknown collection: ${name}`);
      const missing = missingEnv(env, [...AUTH_ENV, 'APPWRITE_DATABASE_ID', envName]);
      if (missing.length) throw new AppwriteConfigError(missing);
      const base = `/v1/databases/${encodeURIComponent(env.APPWRITE_DATABASE_ID)}` +
        `/collections/${encodeURIComponent(env[envName])}/documents`;
      return documentId ? `${base}/${encodeURIComponent(documentId)}` : base;
    },

    async createDocument(name, data) {
      return request(this.collectionPath(name), {
        method: 'POST',
        body: { documentId: 'unique()', data },
      });
    },

    async listDocuments(name) {
      const data = await request(this.collectionPath(name));
      return Array.isArray(data?.documents) ? data.documents : [];
    },

    async getDocument(name, documentId) {
      try {
        return await request(this.collectionPath(name, documentId));
      } catch (err) {
        if (err instanceof AppwriteApiError && err.status === 404) return null;
        throw err;
      }
    },

    async updateDocument(name, documentId, data) {
      return request(this.collectionPath(name, documentId), {
        method: 'PATCH',
        body: { data },
      });
    },

    async deleteDocument(name, documentId) {
      return request(this.collectionPath(name, documentId), { method: 'DELETE' });
    },

    // Create-or-replace a document with a caller-chosen id (settings,
    // per-user usage, pair connection state). Id must be Appwrite-safe.
    async upsertDocument(name, documentId, data) {
      const existing = await this.getDocument(name, documentId);
      if (existing) {
        return request(this.collectionPath(name, documentId), { method: 'PATCH', body: { data } });
      }
      return request(this.collectionPath(name), {
        method: 'POST',
        body: { documentId, data },
      });
    },

    // ---- Phase 3: media storage (Appwrite Storage) ---------------------
    isStorageConfigured() {
      return missingEnv(env, [...AUTH_ENV, 'APPWRITE_MEDIA_BUCKET_ID']).length === 0;
    },

    async uploadFile({ fileName, mimeType, bytes }) {
      const missing = missingEnv(env, [...AUTH_ENV, 'APPWRITE_MEDIA_BUCKET_ID']);
      if (missing.length) throw new AppwriteConfigError(missing);
      const form = new FormData();
      form.append('fileId', 'unique()');
      form.append('file', new Blob([bytes], { type: mimeType || 'application/octet-stream' }), fileName);
      const res = await fetchImpl(
        `${endpoint()}/v1/storage/buckets/${encodeURIComponent(env.APPWRITE_MEDIA_BUCKET_ID)}/files`,
        {
          method: 'POST',
          headers: {
            'x-appwrite-project': env.APPWRITE_PROJECT_ID,
            'x-appwrite-key': env.APPWRITE_API_KEY,
          },
          body: form,
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new AppwriteApiError(res.status, data);
      return data;
    },
  };
}

export function publicDoc(doc) {
  if (!doc) return null;
  const { $id, $createdAt, $updatedAt, ...rest } = doc;
  return { id: $id, createdAt: rest.createdAt ?? $createdAt ?? null, updatedAt: $updatedAt ?? null, ...rest };
}

// Shape an Appwrite user for our API. isOwner is decided by the caller
// using owner.js with emailVerified taken from Appwrite, not the client.
export function publicUser(appwriteUser) {
  if (!appwriteUser) return null;
  return {
    id: appwriteUser.$id,
    name: appwriteUser.name ?? '',
    email: appwriteUser.email ?? '',
    emailVerified: appwriteUser.emailVerification === true,
    phone: appwriteUser.phone ?? '',
    phoneVerified: appwriteUser.phoneVerification === true,
  };
}

export function publicProfile(doc, user) {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    bio: doc?.bio ?? '',
    photoUrl: doc?.photoUrl ?? '',
    coverUrl: doc?.coverUrl ?? '',
    status: doc?.status ?? '',
    appLock: doc?.appLock === true,
  };
}
