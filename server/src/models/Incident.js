const { Schema, model } = require('mongoose');

const eventSchema = new Schema(
  {
    type: { type: String, enum: ['created', 'status_change', 'note', 'edited'], required: true },
    from: String,
    to: String,
    message: { type: String, maxlength: 500, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const incidentSchema = new Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true, minlength: [3, 'Title must be at least 3 characters'], maxlength: 120 },
    service: { type: String, required: [true, 'Service is required'], trim: true, maxlength: 60 },
    severity: { type: String, enum: { values: ['low', 'medium', 'high', 'critical'], message: 'Invalid severity' }, default: 'medium' },
    status: { type: String, enum: ['open', 'investigating', 'resolved'], default: 'open' },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    slaDueAt: { type: Date, required: true },
    acknowledgedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
    events: { type: [eventSchema], default: [] },
  },
  { timestamps: true }
);

incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ createdAt: -1 });

module.exports = model('Incident', incidentSchema);
