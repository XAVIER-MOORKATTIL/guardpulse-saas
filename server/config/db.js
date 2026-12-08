const mongoose = require('mongoose')

const connectDB = async () => {
  const { MONGODB_URI } = process.env

  if (!MONGODB_URI) {
    const error = new Error('MONGODB_URI is missing. Set it in the server environment.')
    console.error(`[MongoDB] ${error.message}`)
    throw error
  }

  try {
    await mongoose.connect(MONGODB_URI)
    console.log('[MongoDB] Connected to MongoDB Atlas')
  } catch (error) {
    console.error(`[MongoDB] Connection failed: ${error.message}`)
    throw error
  }
}

module.exports = connectDB
