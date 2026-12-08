const Tenant = require('../models/Tenant')
const FirewallRule = require('../models/FirewallRule')

const seedData = async () => {
  const [tenantCount, ruleCount] = await Promise.all([
    Tenant.countDocuments(),
    FirewallRule.countDocuments(),
  ])

  if (tenantCount === 0) {
    await Tenant.insertMany([
      {
        siteKey: 'gp_live_shopnova_01',
        siteName: 'ShopNova E-Commerce',
        domain: 'shopnova.demo',
        failMode: 'FAIL_CLOSED',
        cookieBannerEnabled: true,
      },
      {
        siteKey: 'gp_live_finpulse_02',
        siteName: 'FinPulse Media',
        domain: 'finpulse.demo',
        failMode: 'FAIL_OPEN',
        cookieBannerEnabled: true,
      },
    ])
    console.log('[Seed] Tenant collection seeded')
  }

  if (ruleCount === 0) {
    await FirewallRule.insertMany([
      {
        name: 'Cloudflare 2019 WAF Rule #100042',
        pattern: '.*(?:.*=.*)',
        targetField: 'url',
        complexityClass: 'O(2^n) Exponential',
        isVulnerable: true,
        isActive: true,
        description:
          "Overlapping greedy wildcards that trigger exponential backtracking on URLs/cookies lacking a trailing '='.",
      },
      {
        name: 'Cloudflare Patched Linear Rule',
        pattern: '[^=]*=.*',
        targetField: 'url',
        complexityClass: 'O(n) Linear',
        isVulnerable: false,
        isActive: false,
        description: 'Negated character class removes overlapping backtracking paths.',
      },
      {
        name: 'Bot User-Agent Nested Quantifier',
        pattern: '^([a-zA-Z0-9]+)*Bot$',
        targetField: 'userAgent',
        complexityClass: 'O(2^n) Exponential',
        isVulnerable: true,
        isActive: false,
        description: 'Catastrophic nested quantifier on custom scraper User-Agents.',
      },
    ])
    console.log('[Seed] Firewall rule collection seeded')
  }
}

module.exports = seedData
