const cors = require('cors')
const express = require('express')
const path = require('node:path')
const { rateLimit } = require('express-rate-limit')
const connectDB = require('./config/db')
const seedData = require('./seed/seedData')
const apiRoutes = require('./routes/apiRoutes')

require('dotenv').config({ path: path.join(__dirname, '.env') })

const app = express()

app.use(cors())
app.use(express.json())
app.use(
  '/api',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }),
)
app.use(apiRoutes)

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '..', 'client', 'dist')
  app.use(express.static(clientDist))

  app.get(/^(?!\/api(?:\/|$)|\/gatekeeper\.js$).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'))
  })
}

app.use((error, _req, res, _next) => {
  console.error(`[API] ${error.message}`)
  res.status(500).json({ error: 'Internal server error.' })
})

const port = process.env.PORT || 5000

const startServer = async () => {
  await connectDB()
  await seedData()

  app.listen(port, () => {
    console.log(`GuardPulse server listening on port ${port}`)
  })
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Unable to start GuardPulse server: ${error.message}`)
    process.exit(1)
  })
}

module.exports = { app, startServer }
