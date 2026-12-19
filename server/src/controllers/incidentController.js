const mongoose = require("mongoose");
const Incident = require("../models/Incident");
const { slaDueAt, canTransition } = require("../services/workflow");

const STATUSES = ["open", "investigating", "resolved"];
const SEVERITIES = ["low", "medium", "high", "critical"];

const httpError = (status, message) =>
  Object.assign(new Error(message), { status });
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseIntParam = (value, fallback, field) => {
  if (value === undefined || value === "") return fallback;
  if (!/^-?\d+$/.test(String(value)))
    throw httpError(400, `Invalid ${field} parameter`);
  return parseInt(value, 10);
};

const loadById = async (id) => {
  if (!mongoose.isValidObjectId(id))
    throw httpError(400, "Invalid incident id");
  const doc = await Incident.findById(id);
  if (!doc) throw httpError(404, "Incident not found");
  return doc;
};

const requireText = (value, max, field = "message") => {
  if (typeof value !== "string" || !value.trim())
    throw httpError(400, `${field} is required`);
  if (value.trim().length > max)
    throw httpError(400, `${field} must be at most ${max} characters`);
  return value.trim();
};

exports.list = async (req, res) => {
  const { status, severity, q, overdue } = req.query;
  if (status && !STATUSES.includes(status))
    throw httpError(400, "Invalid status filter");
  if (severity && !SEVERITIES.includes(severity))
    throw httpError(400, "Invalid severity filter");
  if (overdue !== undefined && overdue !== "true" && overdue !== "false")
    throw httpError(400, "Invalid overdue filter");

  const page = Math.max(parseIntParam(req.query.page, 1, "page"), 1);
  const limit = Math.min(
    Math.max(parseIntParam(req.query.limit, 10, "limit"), 1),
    100,
  );
  const filter = {};
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (q) {
    const rx = new RegExp(escapeRegex(String(q)), "i");
    filter.$or = [{ title: rx }, { service: rx }];
  }
  if (overdue === "true") {
    filter.$and = [
      { slaDueAt: { $lt: new Date() } },
      { status: { $ne: "resolved" } },
    ];
  }

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .select("-events")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Incident.countDocuments(filter),
  ]);
  res.json({
    items,
    total,
    page,
    pages: Math.max(Math.ceil(total / limit), 1),
  });
};

exports.create = async (req, res) => {
  const { title, service, severity, description } = req.body;
  const now = new Date();
  const doc = await Incident.create({
    title,
    service,
    severity,
    description,
    slaDueAt: slaDueAt(severity || "medium", now),
    events: [{ type: "created", message: "Incident logged", at: now }],
  });
  res.status(201).json(doc);
};

exports.get = async (req, res) => res.json(await loadById(req.params.id));

exports.update = async (req, res) => {
  const doc = await loadById(req.params.id);
  const changed = [];
  for (const f of ["title", "service", "description"]) {
    if (req.body[f] !== undefined) {
      if (typeof req.body[f] !== "string")
        throw httpError(400, `${f} must be a string`);
      if (req.body[f] !== doc[f]) {
        doc[f] = req.body[f];
        changed.push(f);
      }
    }
  }
  if (req.body.severity !== undefined) {
    if (typeof req.body.severity !== "string")
      throw httpError(400, "severity must be a string");
    if (req.body.severity !== doc.severity) {
      const from = doc.severity;
      doc.severity = req.body.severity;
      if (SEVERITIES.includes(doc.severity))
        doc.slaDueAt = slaDueAt(doc.severity, doc.createdAt);
      doc.events.push({
        type: "edited",
        from,
        to: doc.severity,
        message: "Severity changed; SLA recalculated",
      });
    }
  }
  if (changed.length)
    doc.events.push({
      type: "edited",
      message: `Updated: ${changed.join(", ")}`,
    });
  await doc.save(); // save() runs schema validators
  res.json(doc);
};

exports.changeStatus = async (req, res) => {
  const doc = await loadById(req.params.id);
  const to = req.body.status;
  if (!STATUSES.includes(to)) throw httpError(400, "Invalid status");
  if (!canTransition(doc.status, to))
    throw httpError(409, `Cannot move from ${doc.status} to ${to}`);
  const message =
    req.body.message === undefined ? "" : requireText(req.body.message, 500);

  const now = new Date();
  const from = doc.status;
  doc.status = to;
  if (to !== "open" && !doc.acknowledgedAt) doc.acknowledgedAt = now;
  doc.resolvedAt = to === "resolved" ? now : null;
  doc.events.push({ type: "status_change", from, to, message, at: now });
  await doc.save();
  res.json(doc);
};

exports.addNote = async (req, res) => {
  const doc = await loadById(req.params.id);
  doc.events.push({
    type: "note",
    message: requireText(req.body.message, 500),
  });
  await doc.save();
  res.status(201).json(doc);
};

exports.remove = async (req, res) => {
  const doc = await loadById(req.params.id);
  await doc.deleteOne();
  res.status(204).end();
};

exports.stats = async (req, res) => {
  const [byStatusRows, bySeverityRows, mttr, mtta, breached] =
    await Promise.all([
      Incident.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Incident.aggregate([
        { $group: { _id: "$severity", count: { $sum: 1 } } },
      ]),
      Incident.aggregate([
        { $match: { status: "resolved", resolvedAt: { $ne: null } } },
        {
          $group: {
            _id: null,
            avgMs: { $avg: { $subtract: ["$resolvedAt", "$createdAt"] } },
          },
        },
      ]),
      Incident.aggregate([
        { $match: { acknowledgedAt: { $ne: null } } },
        {
          $group: {
            _id: null,
            avgMs: { $avg: { $subtract: ["$acknowledgedAt", "$createdAt"] } },
          },
        },
      ]),
      Incident.countDocuments({
        status: { $ne: "resolved" },
        slaDueAt: { $lt: new Date() },
      }),
    ]);
  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  res.json({
    byStatus: toMap(byStatusRows),
    bySeverity: toMap(bySeverityRows),
    mttrMs: mttr[0]?.avgMs ?? null,
    mttaMs: mtta[0]?.avgMs ?? null,
    slaBreached: breached,
  });
};
