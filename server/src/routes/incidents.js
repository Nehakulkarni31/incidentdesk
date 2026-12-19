const router = require('express').Router();
const c = require('../controllers/incidentController');

// Express 4 does not catch rejected promises; this forwards them to the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/stats', wrap(c.stats)); // must be registered before '/:id'
router.route('/').get(wrap(c.list)).post(wrap(c.create));
router.route('/:id').get(wrap(c.get)).patch(wrap(c.update)).delete(wrap(c.remove));
router.post('/:id/status', wrap(c.changeStatus));
router.post('/:id/notes', wrap(c.addNote));

module.exports = router;
