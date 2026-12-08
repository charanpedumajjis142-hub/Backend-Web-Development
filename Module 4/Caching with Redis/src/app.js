
'use strict';

// Load environment variables
require('dotenv').config();

const express = require('express');
const db = require('./db');

// Import Redis cache functions
const { cacheGet, cacheSet, cacheDel } = require('./cache');

const app = express();
app.use(express.json());

// Cache configuration
const FEED_KEY = 'feed:trending';
const FEED_TTL = 60; // 60 seconds

// Health check route
app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// GET /feed - Cache-Aside Pattern
app.get('/feed', async (req, res) => {
  try {
    // Step 1: Check Redis cache
    const cachedPosts = await cacheGet(FEED_KEY);

    // Step 2: If cache exists, return cached data
    if (cachedPosts !== null) {
      console.log('[feed] HIT');
      res.set('X-Cache', 'HIT');
      return res.json(cachedPosts);
    }

    // Step 3: Cache miss - fetch data from database
    const t0 = Date.now();
    const posts = await db.getTrendingPosts();

    // Step 4: Store data in Redis for 60 seconds
    await cacheSet(FEED_KEY, posts, FEED_TTL);

    console.log(`[feed] MISS - DB ${Date.now() - t0}ms`);

    // Step 5: Return database data
    res.set('X-Cache', 'MISS');
    return res.json(posts);

  } catch (err) {
    console.error('[feed] error:', err);
    return res.status(500).json({
      error: 'Internal server error'
    });
  }
});

// POST /posts - Create a post and invalidate the feed cache
app.post('/posts', async (req, res) => {
  try {
    // Create new post
    const post = await db.createPost(req.body);

    // Delete old cached feed
    await cacheDel(FEED_KEY);

    return res.status(201).json(post);

  } catch (err) {
    console.error('[posts] error:', err);
    return res.status(500).json({
      error: 'Internal server error'
    });
  }
});

// Start server
const PORT = process.env.PORT || 3000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server on http://localhost:${PORT}`);
  });
}

// Export app for automated tests
module.exports = { app };
