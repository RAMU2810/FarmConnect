import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { models } from '../models/index.js';
import {
  reserveProduceInventory,
  restoreProduceInventory
} from '../data/repository.js';
import { test } from 'node:test';

test('Mongo inventory reservations and restorations use update pipelines', async () => {
  const model = models.produceListings;
  const originalReadyState = mongoose.connection.readyState;
  const originalFindOneAndUpdate = model.collection.findOneAndUpdate;
  const updates = [];

  try {
    mongoose.connection.readyState = 1;
    model.collection.findOneAndUpdate = async (filter, update) => {
      updates.push({ filter, update });
      return {
        id: 'mongo-pipeline-test',
        quantity: updates.length === 1 ? 20 : 50,
        status: 'available'
      };
    };

    const reserved = await reserveProduceInventory('mongo-pipeline-test', 30);
    const restored = await restoreProduceInventory('mongo-pipeline-test', 30);

    assert.equal(reserved.quantity, 20);
    assert.equal(restored.quantity, 50);
    assert.equal(Array.isArray(updates[0].update), true);
    assert.equal(Array.isArray(updates[1].update), true);
  } finally {
    model.collection.findOneAndUpdate = originalFindOneAndUpdate;
    mongoose.connection.readyState = originalReadyState;
  }
});
