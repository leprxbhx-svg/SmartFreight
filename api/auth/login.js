const handleRequest = require('../../server/index.js');
module.exports = async function handler(req, res) { return handleRequest(req, res); };