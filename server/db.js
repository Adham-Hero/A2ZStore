import mongoose from 'mongoose'
import { config } from './config.js'

let pending // shared promise: many requests at once -> one connection attempt

// Safe to call many times (every Vercel request calls it): it connects once and then reuses the connection.
export function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve()
  if (pending) return pending
  mongoose.set('strictQuery', true)
  pending = mongoose
    .connect(config.mongoUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 })
    .then(() => {
      console.log(`[db] connected to "${mongoose.connection.name}"`)
    })
    .catch((err) => {
      pending = undefined // a failed attempt must not be remembered, or the app would stay broken
      console.error(`\n[db] Could not connect to MongoDB at ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`)
      console.error(`[db] ${err.message}`)
      console.error('[db] Check MONGODB_URI and that MongoDB Atlas "Network Access" allows your server (0.0.0.0/0 for Vercel).\n')
      throw err
    })
  return pending
}

export const dbReady = () => mongoose.connection.readyState === 1
