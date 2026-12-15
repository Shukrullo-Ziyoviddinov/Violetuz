/**
 * Kanal postlari — alohida collection va route.
 * Kino / shorts / comment modullariga ulanmaydi.
 */
const router = require('./post.routes');
const Post = require('./Post.model');
const postService = require('./post.service');
const seedPosts = require('./seedPosts');

module.exports = {
  router,
  Post,
  postService,
  seedPosts,
};
