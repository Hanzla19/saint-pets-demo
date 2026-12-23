const Stripe = require('stripe');
const { env } = require('../config/env');
const AppError = require('../utils/AppError');

let client = null;
// Pinned so event/object shapes never change underneath us when Stripe releases a new API version.
const API_VERSION = '2024-06-20';

function getStripe() {
  if (client) return client;
  if (!env.stripeSecretKey) throw new AppError('Payments are not configured yet.', 503);
  client = new Stripe(env.stripeSecretKey, { apiVersion: API_VERSION });
  return client;
}
function setStripeClient(c) { client = c; } // used by tests

module.exports = { getStripe, setStripeClient, Stripe };
