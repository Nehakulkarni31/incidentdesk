const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../src/app");
const Incident = require("../src/models/Incident");
const { connect, disconnect } = require("./helpers");

beforeAll(connect, 180000);
afterAll(disconnect);
afterEach(() => Incident.deleteMany({}));

const valid = {
  title: "API latency spike",
  service: "payments",
  severity: "high",
};
const create = (body = valid) => request(app).post("/api/incidents").send(body);

describe("create & validation", () => {
  test("creates incident with SLA, default status and created event", async () => {
    const res = await create();
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("open");
    expect(new Date(res.body.slaDueAt) > new Date()).toBe(true);
    expect(res.body.events[0].type).toBe("created");
  });

  test("ignores client-supplied status/resolvedAt (mass assignment guard)", async () => {
    const res = await create({
      ...valid,
      status: "resolved",
      resolvedAt: new Date(),
    });
    expect(res.body.status).toBe("open");
    expect(res.body.resolvedAt).toBeNull();
  });

  test("rejects short title and bad severity with details", async () => {
    const a = await create({ title: "x", service: "s" });
    expect(a.status).toBe(400);
    expect(a.body.details.length).toBeGreaterThan(0);
    const b = await create({ ...valid, severity: "apocalyptic" });
    expect(b.status).toBe(400);
  });

  test("malformed JSON returns 400", async () => {
    const res = await request(app)
      .post("/api/incidents")
      .set("Content-Type", "application/json")
      .send("{bad");
    expect(res.status).toBe(400);
  });

  test("invalid id -> 400, unknown id -> 404", async () => {
    expect((await request(app).get("/api/incidents/abc")).status).toBe(400);
    expect(
      (
        await request(app).get(
          `/api/incidents/${new mongoose.Types.ObjectId()}`,
        )
      ).status,
    ).toBe(404);
  });
});

describe("status workflow & timeline", () => {
  test("valid transition records event, ackedAt and resolvedAt", async () => {
    const { body } = await create();
    const inv = await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "investigating", message: "looking" });
    expect(inv.status).toBe(200);
    expect(inv.body.acknowledgedAt).toBeTruthy();
    const res = await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "resolved" });
    expect(res.body.resolvedAt).toBeTruthy();
    expect(res.body.events.map((e) => e.type)).toEqual([
      "created",
      "status_change",
      "status_change",
    ]);
  });

  test("illegal transition -> 409; reopening clears resolvedAt", async () => {
    const { body } = await create();
    const same = await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "open" });
    expect(same.status).toBe(409);
    await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "resolved" });
    const bad = await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "investigating" });
    expect(bad.status).toBe(409);
    const reopened = await request(app)
      .post(`/api/incidents/${body._id}/status`)
      .send({ status: "open" });
    expect(reopened.body.resolvedAt).toBeNull();
  });

  test("notes are appended and validated", async () => {
    const { body } = await create();
    const ok = await request(app)
      .post(`/api/incidents/${body._id}/notes`)
      .send({ message: "Rolled back deploy" });
    expect(ok.status).toBe(201);
    expect(ok.body.events.at(-1).message).toBe("Rolled back deploy");
    const empty = await request(app)
      .post(`/api/incidents/${body._id}/notes`)
      .send({ message: "   " });
    expect(empty.status).toBe(400);
    const tooLong = await request(app)
      .post(`/api/incidents/${body._id}/notes`)
      .send({ message: "n".repeat(501) });
    expect(tooLong.status).toBe(400);
  });

  test("changing severity recalculates SLA", async () => {
    const { body } = await create({ ...valid, severity: "low" });
    const res = await request(app)
      .patch(`/api/incidents/${body._id}`)
      .send({ severity: "critical" });
    expect(new Date(res.body.slaDueAt) < new Date(body.slaDueAt)).toBe(true);
  });

  test.each([
    ["title", 42],
    ["service", ["payments"]],
    ["description", { text: "details" }],
    ["severity", null],
  ])("rejects non-string %s on PATCH", async (field, value) => {
    const { body } = await create();
    const res = await request(app)
      .patch(`/api/incidents/${body._id}`)
      .send({ [field]: value });
    expect(res.status).toBe(400);
  });
});

describe("list, filters, stats", () => {
  test.each(["page=2junk", "limit=2junk"])(
    "rejects malformed pagination parameter %s",
    async (query) => {
      const res = await request(app).get(`/api/incidents?${query}`);
      expect(res.status).toBe(400);
    },
  );

  test("filters, search, pagination, invalid filter", async () => {
    const base = Date.now();
    await Incident.create([
      { ...valid, slaDueAt: new Date(base + 1e6) },
      {
        title: "Disk full",
        service: "logs",
        severity: "low",
        slaDueAt: new Date(base + 1e6),
      },
      {
        title: "Cache miss storm",
        service: "cache",
        severity: "low",
        slaDueAt: new Date(base + 1e6),
      },
    ]);
    expect(
      (await request(app).get("/api/incidents?severity=low")).body.total,
    ).toBe(2);
    expect(
      (await request(app).get("/api/incidents?q=pay")).body.items[0].service,
    ).toBe("payments");
    const p = await request(app).get("/api/incidents?limit=2&page=2");
    expect(p.body.items).toHaveLength(1);
    expect(p.body.pages).toBe(2);
    expect((await request(app).get("/api/incidents?status=nope")).status).toBe(
      400,
    );
    expect((await request(app).get("/api/incidents?q=.*")).body.total).toBe(0); // regex is escaped
  });

  test("overdue filter includes only unresolved SLA breaches", async () => {
    const now = Date.now();
    await Incident.create([
      { ...valid, status: "open", slaDueAt: new Date(now - 1000) },
      {
        ...valid,
        status: "investigating",
        title: "Investigating breach",
        slaDueAt: new Date(now - 1000),
      },
      {
        ...valid,
        status: "resolved",
        title: "Resolved breach",
        slaDueAt: new Date(now - 1000),
      },
      { ...valid, title: "On track", slaDueAt: new Date(now + 60000) },
    ]);
    const overdue = await request(app).get("/api/incidents?overdue=true");
    expect(overdue.status).toBe(200);
    expect(overdue.body.total).toBe(2);
    expect(overdue.body.items.every((item) => item.status !== "resolved")).toBe(
      true,
    );
    expect(
      (await request(app).get("/api/incidents?overdue=false")).body.total,
    ).toBe(4);
    expect(
      (await request(app).get("/api/incidents?overdue=maybe")).status,
    ).toBe(400);
    const resolvedOverdue = await request(app).get(
      "/api/incidents?overdue=true&status=resolved",
    );
    expect(resolvedOverdue.status).toBe(200);
    expect(resolvedOverdue.body.total).toBe(0);
    expect(resolvedOverdue.body.items).toHaveLength(0);
  });

  test("stats: counts, MTTR, SLA breaches", async () => {
    const now = Date.now();
    await Incident.create([
      {
        ...valid,
        status: "resolved",
        createdAt: new Date(now - 2 * 3600000),
        resolvedAt: new Date(now - 3600000),
        acknowledgedAt: new Date(now - 7000000),
        slaDueAt: new Date(now + 1e6),
      },
      { ...valid, slaDueAt: new Date(now - 1000) }, // open and overdue
    ]);
    const { body } = await request(app).get("/api/incidents/stats");
    expect(body.byStatus).toEqual({ resolved: 1, open: 1 });
    expect(body.mttrMs).toBeCloseTo(3600000, -3);
    expect(body.slaBreached).toBe(1);
  });

  test("delete returns 204 then 404", async () => {
    const { body } = await create();
    expect(
      (await request(app).delete(`/api/incidents/${body._id}`)).status,
    ).toBe(204);
    expect((await request(app).get(`/api/incidents/${body._id}`)).status).toBe(
      404,
    );
  });
});
