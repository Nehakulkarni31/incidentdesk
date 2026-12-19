const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongod;
// In CI a real Mongo service is provided via MONGO_URI; locally we spin up an in-memory one.
exports.connect = async () => {
  let uri = process.env.MONGO_URI;
  if (!uri) { mongod = await MongoMemoryServer.create(); uri = mongod.getUri(); }
  await mongoose.connect(uri, { dbName: 'incidentdesk_test' });
};
exports.disconnect = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
};
