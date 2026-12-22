import {database} from './config.js'
import {blobStore} from './blobstore.js'
// PostgreSQL is used as soon as DATABASE_URL exists. Existing profiles are copied on first use.
export const store=database?(await import('./pgstore.js')).pgStore(database):blobStore
