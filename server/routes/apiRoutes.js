const express = require('express')
const controller = require('../controllers/gatekeeperController')

const router = express.Router()

router.get('/gatekeeper.js', controller.getGatekeeperScript)
router.post('/api/gatekeeper/verify', controller.verifyRequest)
router.post('/api/gatekeeper/kill-switch', controller.killSwitch)
router.get('/api/tenants', controller.getTenants)
router.patch('/api/tenants/:id/fail-mode', controller.updateFailMode)
router.get('/api/rules', controller.getRules)
router.post('/api/rules', controller.createRule)
router.patch('/api/rules/:id/activate', controller.activateRule)
router.patch('/api/rules/:id/canary', controller.updateRuleCanary)
router.post('/api/audit-regex', controller.auditRegexRoute)
router.get('/api/telemetry', controller.getTelemetry)

module.exports = router
