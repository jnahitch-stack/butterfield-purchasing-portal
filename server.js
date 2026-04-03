 import express from "express";
import crypto from "crypto";
import nodemailer from "nodemailer";

const app = express();
const port = process.env.PORT || 3000;
const appBaseUrl = process.env.APP_BASE_URL || `http://localhost:${port}`;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT || 587) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

const PURCHASING_EMAIL = "purchasing@butterfieldsigns.co.uk";
const requests = new Map();

function createId() {
  return crypto.randomBytes(6).toString("hex").toUpperCase();
}

function createToken() {
  return crypto.randomBytes(18).toString("hex");
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return escapeHtml(value);
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function getStatusCounts() {
  const counts = { submitted: 0, ordered: 0, received: 0 };
  for (const request of requests.values()) {
    counts[request.status] = (counts[request.status] || 0) + 1;
  }
  return counts;
}

function renderLayout(title, body, scripts = "") {
  return `
  <!doctype html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      :root {
        --bg: #f4f6f8;
        --panel: #ffffff;
        --panel-2: #f9fafb;
        --text: #14213d;
        --muted: #6b7280;
        --line: #dbe1e8;
        --brand: #0f3b68;
        --brand-2: #1f5f9a;
        --accent: #f4b400;
        --success: #1f7a3f;
        --warning: #a16207;
        --danger: #b42318;
        --shadow: 0 10px 30px rgba(15, 59, 104, 0.08);
        --radius: 18px;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: Arial, Helvetica, sans-serif;
        background: linear-gradient(180deg, #eef3f8 0%, var(--bg) 100%);
        color: var(--text);
      }
      a { color: var(--brand-2); }
      .shell {
        max-width: 1280px;
        margin: 0 auto;
        padding: 24px;
      }
      .topbar {
        background: linear-gradient(135deg, var(--brand) 0%, #173f73 100%);
        color: white;
        border-radius: 24px;
        padding: 24px 28px;
        box-shadow: var(--shadow);
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 16px;
        align-items: center;
        margin-bottom: 24px;
      }
      .brand-wrap {
        display: flex;
        align-items: center;
        gap: 16px;
      }
      .logo-mark {
        width: 220px;
        min-height: 64px;
        border-radius: 18px;
        background: white;
        padding: 8px 14px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .brand-copy h1 {
        margin: 0;
        font-size: 28px;
      }
      .brand-copy p {
        margin: 6px 0 0;
        color: rgba(255,255,255,0.86);
      }
      .nav {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }
      .nav a {
        text-decoration: none;
        color: white;
        padding: 11px 16px;
        border-radius: 999px;
        border: 1px solid rgba(255,255,255,0.22);
        background: rgba(255,255,255,0.08);
        font-weight: 700;
      }
      .grid {
        display: grid;
        grid-template-columns: 1.25fr 0.9fr;
        gap: 24px;
      }
      .panel {
        background: var(--panel);
        border: 1px solid var(--line);
        border-radius: var(--radius);
        box-shadow: var(--shadow);
      }
      .panel-head {
        padding: 22px 24px 0;
      }
      .panel-head h2, .panel-head h3 {
        margin: 0 0 6px;
      }
      .panel-head p {
        margin: 0;
        color: var(--muted);
      }
      .panel-body {
        padding: 24px;
      }
      .metrics {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
        margin-bottom: 24px;
      }
      .metric {
        border: 1px solid var(--line);
        background: linear-gradient(180deg, #fff 0%, var(--panel-2) 100%);
        border-radius: 18px;
        padding: 18px;
      }
      .metric span {
        display: block;
        color: var(--muted);
        font-size: 13px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.4px;
      }
      .metric strong {
        display: block;
        margin-top: 8px;
        font-size: 32px;
      }
      .form-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }
      .full { grid-column: 1 / -1; }
      label {
        display: block;
        margin-bottom: 8px;
        font-size: 14px;
        font-weight: 700;
      }
      input, select, textarea {
        width: 100%;
        padding: 13px 14px;
        border-radius: 14px;
        border: 1px solid var(--line);
        background: white;
        color: var(--text);
        font-size: 14px;
      }
      textarea {
        min-height: 110px;
        resize: vertical;
      }
      .actions {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        align-items: center;
        margin-top: 24px;
      }
      .btn {
        display: inline-block;
        padding: 13px 18px;
        border: 0;
        border-radius: 14px;
        text-decoration: none;
        cursor: pointer;
        font-weight: 700;
      }
      .btn-primary {
        background: var(--brand);
        color: white;
      }
      .btn-secondary {
        background: white;
        color: var(--brand);
        border: 1px solid var(--line);
      }
      .btn-success {
        background: var(--success);
        color: white;
      }
      .note {
        color: var(--muted);
        font-size: 13px;
      }
      .helper {
        background: #fff8e7;
        border: 1px solid #f2d27b;
        color: #7a5300;
        border-radius: 14px;
        padding: 14px 16px;
        font-size: 13px;
        margin-bottom: 18px;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th, td {
        text-align: left;
        padding: 12px 10px;
        border-bottom: 1px solid var(--line);
        vertical-align: top;
        font-size: 14px;
      }
      th {
        color: var(--muted);
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }
      .pill {
        display: inline-flex;
        align-items: center;
        border-radius: 999px;
        padding: 7px 11px;
        font-size: 12px;
        font-weight: 700;
      }
      .pill-submitted { background: #e8f1fb; color: #1d4f8c; }
      .pill-ordered { background: #fff4dd; color: #9a6700; }
      .pill-received { background: #e8f8ee; color: #1f7a3f; }
      .empty {
        padding: 22px;
        border: 1px dashed var(--line);
        border-radius: 16px;
        color: var(--muted);
        background: var(--panel-2);
      }
      .summary-table td {
        padding: 10px 8px;
      }
      .summary-table td:first-child {
        width: 220px;
        color: var(--muted);
        font-weight: 700;
      }
      .logo-mark img {
        max-height: 48px;
        width: auto;
        display: block;
      }
      @media (max-width: 980px) {
        .grid { grid-template-columns: 1fr; }
      }
      @media (max-width: 720px) {
        .form-grid, .metrics { grid-template-columns: 1fr; }
        .shell { padding: 16px; }
        .topbar { padding: 20px; }
        .logo-mark { width: 180px; }
      }
    </style>
  </head>
  <body>
    <div class="shell">
      <div class="topbar">
        <div class="brand-wrap">
          <div class="logo-mark">
            <img src="https://butterfieldsigns.com/wp-content/uploads/2019/03/Logo@2x.png" alt="Butterfield Signs logo" />
          </div>
          <div class="brand-copy">
            <h1>Butterfield Signs</h1>
            <p>Purchasing request portal</p>
          </div>
        </div>
        <div class="nav">
          <a href="/">New request</a>
          <a href="/dashboard">Request dashboard</a>
        </div>
      </div>
      ${body}
    </div>
    ${scripts}
  </body>
  </html>`;
}

function renderStatusPill(status) {
  return `<span class="pill pill-${escapeHtml(status)}">${escapeHtml(status.charAt(0).toUpperCase() + status.slice(1))}</span>`;
}

function renderSummary(r) {
  return `
  <table class="summary-table" style="width:100%;border-collapse:collapse;">
    <tr><td><strong>Request ID</strong></td><td>${escapeHtml(r.id)}</td></tr>
    <tr><td><strong>Status</strong></td><td>${renderStatusPill(r.status)}</td></tr>
    <tr><td><strong>Requestor Name</strong></td><td>${escapeHtml(r.requestorName)}</td></tr>
    <tr><td><strong>Email</strong></td><td>${escapeHtml(r.email)}</td></tr>
    <tr><td><strong>Department</strong></td><td>${escapeHtml(r.department)}</td></tr>
    <tr><td><strong>Job Number</strong></td><td>${escapeHtml(r.jobNumber)}</td></tr>
    <tr><td><strong>Purchase Type</strong></td><td>${escapeHtml(r.purchaseType)}</td></tr>
    <tr><td><strong>Description</strong></td><td>${escapeHtml(r.description)}</td></tr>
    <tr><td><strong>Preferred Supplier</strong></td><td>${escapeHtml(r.supplier || "Not provided")}</td></tr>
    <tr><td><strong>Delivery Location</strong></td><td>${escapeHtml(r.deliveryLocation)}</td></tr>
    <tr><td><strong>Site Address</strong></td><td>${escapeHtml(r.siteAddress || "Not provided")}</td></tr>
    <tr><td><strong>What3Words</strong></td><td>${escapeHtml(r.what3words || "Not provided")}</td></tr>
    <tr><td><strong>Required Date</strong></td><td>${escapeHtml(formatDate(r.requiredDate))}</td></tr>
  </table>`;
}

function renderEmailShell(title, bodyHtml) {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:760px;margin:0 auto;background:#ffffff;color:#14213d;">
    <div style="background:#0f3b68;padding:20px 24px;color:#ffffff;">
      <div style="font-size:24px;font-weight:700;">Butterfield Signs</div>
      <div style="opacity:0.9;margin-top:4px;">Purchasing request portal</div>
    </div>
    <div style="padding:24px;border:1px solid #dbe1e8;border-top:none;">
      <h2 style="margin-top:0;">${escapeHtml(title)}</h2>
      ${bodyHtml}
    </div>
  </div>`;
}

async function sendEmail({ to, subject, html }) {
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject,
    html
  });
}

async function sendSubmission(r) {
  const ordered = `${appBaseUrl}/ordered/${r.orderedToken}`;
  const received = `${appBaseUrl}/received/${r.receivedToken}`;

  await sendEmail({
    to: r.email,
    subject: `Purchase request submitted ${r.id}`,
    html: renderEmailShell(
      "Purchase request submitted",
      `<p>Your request has been submitted successfully and sent to purchasing.</p>${renderSummary(r)}`
    )
  });

  await sendEmail({
    to: PURCHASING_EMAIL,
    subject: `New purchase request ${r.jobNumber}`,
    html: renderEmailShell(
      "New purchase request awaiting action",
      `
      <p>A new purchasing request has been submitted.</p>
      ${renderSummary(r)}
      <div style="margin-top:24px;display:flex;gap:12px;flex-wrap:wrap;">
        <a href="${ordered}" style="background:#0f3b68;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:12px;font-weight:700;display:inline-block;">Mark ordered</a>
        <a href="${received}" style="background:#1f7a3f;color:#ffffff;text-decoration:none;padding:12px 16px;border-radius:12px;font-weight:700;display:inline-block;">Mark received</a>
      </div>`
    )
  });
}

async function sendOrderedEmail(r) {
  await sendEmail({
    to: r.email,
    subject: `Order placed for request ${r.id}`,
    html: renderEmailShell(
      "Order placed",
      `<p>Your request has now been marked as ordered by purchasing.</p>${renderSummary(r)}`
    )
  });
}

async function sendReceivedEmail(r) {
  await sendEmail({
    to: r.email,
    subject: `Goods received for request ${r.id}`,
    html: renderEmailShell(
      "Goods received",
      `<p>Your request has now been marked as received.</p>${renderSummary(r)}`
    )
  });
}

app.get("/", (req, res) => {
  const counts = getStatusCounts();
  res.send(renderLayout(
    "Butterfield Signs Purchase Request",
    `
    <div class="metrics">
      <div class="metric"><span>Submitted</span><strong>${counts.submitted}</strong></div>
      <div class="metric"><span>Ordered</span><strong>${counts.ordered}</strong></div>
      <div class="metric"><span>Received</span><strong>${counts.received}</strong></div>
    </div>
    <div class="grid">
      <div class="panel">
        <div class="panel-head">
          <h2>New purchasing request</h2>
          <p>Simplified Version 1 fields with conditional site delivery details.</p>
        </div>
        <div class="panel-body">
          <div class="helper">
            Use this form for non-stock materials, subcontract manufacture, structural steel, digital print, access equipment, and professional services. Approval workflow is intentionally excluded.
          </div>
          <form method="post" action="/submit">
            <div class="form-grid">
              <div>
                <label for="requestorName">Requestor Name</label>
                <input id="requestorName" name="requestorName" required />
              </div>
              <div>
                <label for="email">Email</label>
                <input id="email" name="email" type="email" required />
              </div>
              <div>
                <label for="department">Department</label>
                <select id="department" name="department" required>
                  <option value="">Select department</option>
                  <option>Projects</option>
                  <option>Production</option>
                  <option>Installations</option>
                  <option>Sales</option>
                  <option>Design</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label for="jobNumber">Job Number</label>
                <input id="jobNumber" name="jobNumber" required />
              </div>
              <div>
                <label for="purchaseType">Purchase Type</label>
                <select id="purchaseType" name="purchaseType" required>
                  <option value="">Select purchase type</option>
                  <option>Non Stock Materials</option>
                  <option>Sub Contract Manufacture</option>
                  <option>Structural Steel</option>
                  <option>Digital Print</option>
                  <option>Access Equipment</option>
                  <option>Professional Services</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label for="supplier">Preferred Supplier</label>
                <input id="supplier" name="supplier" />
              </div>
              <div class="full">
                <label for="description">Description</label>
                <textarea id="description" name="description" required></textarea>
              </div>
              <div>
                <label for="deliveryLocation">Delivery Location</label>
                <select id="deliveryLocation" name="deliveryLocation" required>
                  <option value="">Select delivery location</option>
                  <option>Site</option>
                  <option>Sunbridge Road</option>
                  <option>Powderworks</option>
                  <option>Northowram</option>
                </select>
              </div>
              <div>
                <label for="requiredDate">Required Date</label>
                <input id="requiredDate" type="date" name="requiredDate" required />
              </div>
              <div class="full" id="siteAddressWrap">
                <label for="siteAddress">Site Address</label>
                <textarea id="siteAddress" name="siteAddress" placeholder="Enter full delivery site address"></textarea>
              </div>
              <div id="what3wordsWrap">
                <label for="what3words">What3Words Location</label>
                <input id="what3words" name="what3words" placeholder="e.g. ///filled.count.soap" />
              </div>
            </div>
            <div class="actions">
              <button class="btn btn-primary" type="submit">Submit request</button>
              <a class="btn btn-secondary" href="/dashboard">Open dashboard</a>
              <span class="note">Submission emails go to the requestor and purchasing@butterfieldsigns.co.uk.</span>
            </div>
          </form>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <h3>How this works</h3>
          <p>Simple status updates without approvals.</p>
        </div>
        <div class="panel-body">
          <table>
            <tr><td><strong>1</strong></td><td>Requestor submits the form.</td></tr>
            <tr><td><strong>2</strong></td><td>Requestor and purchasing both receive an email.</td></tr>
            <tr><td><strong>3</strong></td><td>Purchasing clicks <strong>Mark ordered</strong>.</td></tr>
            <tr><td><strong>4</strong></td><td>Requestor receives order confirmation.</td></tr>
            <tr><td><strong>5</strong></td><td>Goods are received and the receiver clicks <strong>Mark received</strong>.</td></tr>
            <tr><td><strong>6</strong></td><td>Requestor receives final receipt confirmation.</td></tr>
          </table>
        </div>
      </div>
    </div>`,
    `
    <script>
      const delivery = document.getElementById("deliveryLocation");
      const siteAddressWrap = document.getElementById("siteAddressWrap");
      const what3wordsWrap = document.getElementById("what3wordsWrap");
      function toggleSiteFields() {
        const show = delivery.value === "Site";
        siteAddressWrap.style.display = show ? "block" : "none";
        what3wordsWrap.style.display = show ? "block" : "none";
      }
      delivery.addEventListener("change", toggleSiteFields);
      toggleSiteFields();
    </script>`
  ));
});

app.get("/dashboard", (req, res) => {
  const counts = getStatusCounts();
  const rows = [...requests.values()]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((r) => `
    <tr>
      <td>${escapeHtml(r.id)}</td>
      <td>${escapeHtml(r.jobNumber)}</td>
      <td>${escapeHtml(r.requestorName)}</td>
      <td>${escapeHtml(r.department)}</td>
      <td>${escapeHtml(r.purchaseType)}</td>
      <td>${escapeHtml(r.deliveryLocation)}</td>
      <td>${escapeHtml(formatDate(r.requiredDate))}</td>
      <td>${renderStatusPill(r.status)}</td>
      <td>
        <a href="/request/${r.id}">View</a>
      </td>
    </tr>`)
    .join("");

  res.send(renderLayout(
    "Request Dashboard",
    `
    <div class="metrics">
      <div class="metric"><span>Submitted</span><strong>${counts.submitted}</strong></div>
      <div class="metric"><span>Ordered</span><strong>${counts.ordered}</strong></div>
      <div class="metric"><span>Received</span><strong>${counts.received}</strong></div>
    </div>
    <div class="panel">
      <div class="panel-head">
        <h2>Request dashboard</h2>
        <p>Live view of all submitted purchasing requests.</p>
      </div>
      <div class="panel-body">
        ${rows ? `<table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Job</th>
              <th>Requestor</th>
              <th>Department</th>
              <th>Type</th>
              <th>Delivery</th>
              <th>Required</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>` : `<div class="empty">No requests have been submitted yet.</div>`}
      </div>
    </div>`
  ));
});

app.get("/request/:id", (req, res) => {
  const r = requests.get(req.params.id);
  if (!r) {
    return res.status(404).send(renderLayout("Not found", `<div class="panel"><div class="panel-body"><p>Request not found.</p></div></div>`));
  }

  const actions = r.status === "submitted"
    ? `<a class="btn btn-primary" href="/ordered/${r.orderedToken}">Mark ordered</a>
       <a class="btn btn-success" href="/received/${r.receivedToken}">Mark received</a>`
    : r.status === "ordered"
    ? `<a class="btn btn-success" href="/received/${r.receivedToken}">Mark received</a>`
    : `<span class="note">Workflow complete.</span>`;

  res.send(renderLayout(
    `Request ${r.id}`,
    `
    <div class="panel">
      <div class="panel-head">
        <h2>Request ${escapeHtml(r.id)}</h2>
        <p>Detailed view and status actions.</p>
      </div>
      <div class="panel-body">
        ${renderSummary(r)}
        <div class="actions">
          ${actions}
          <a class="btn btn-secondary" href="/dashboard">Back to dashboard</a>
        </div>
      </div>
    </div>`
  ));
});

app.post("/submit", async (req, res) => {
  try {
    const r = {
      id: createId(),
      orderedToken: createToken(),
      receivedToken: createToken(),
      status: "submitted",
      createdAt: new Date().toISOString(),
      requestorName: (req.body.requestorName || "").trim(),
      email: (req.body.email || "").trim(),
      department: (req.body.department || "").trim(),
      jobNumber: (req.body.jobNumber || "").trim(),
      purchaseType: (req.body.purchaseType || "").trim(),
      description: (req.body.description || "").trim(),
      supplier: (req.body.supplier || "").trim(),
      deliveryLocation: (req.body.deliveryLocation || "").trim(),
      siteAddress: (req.body.siteAddress || "").trim(),
      what3words: (req.body.what3words || "").trim(),
      requiredDate: (req.body.requiredDate || "").trim()
    };

    if (!r.requestorName || !r.email || !r.department || !r.jobNumber || !r.purchaseType || !r.description || !r.deliveryLocation || !r.requiredDate) {
      return res.status(400).send("Missing required fields.");
    }

    if (r.deliveryLocation === "Site" && !r.siteAddress) {
      return res.status(400).send("Site Address is required when Delivery Location is Site.");
    }

    requests.set(r.id, r);
    await sendSubmission(r);

    res.send(renderLayout(
      "Submitted",
      `
      <div class="panel">
        <div class="panel-head">
          <h2>Request submitted</h2>
          <p>Your request has been recorded and email notifications have been sent.</p>
        </div>
        <div class="panel-body">
          ${renderSummary(r)}
          <div class="actions">
            <a class="btn btn-primary" href="/">Create another request</a>
            <a class="btn btn-secondary" href="/dashboard">Open dashboard</a>
          </div>
        </div>
      </div>`
    ));
  } catch (error) {
    console.error(error);
    res.status(500).send("Unable to submit request.");
  }
});

app.get("/ordered/:token", async (req, res) => {
  try {
    const r = [...requests.values()].find((x) => x.orderedToken === req.params.token);
    if (!r) return res.status(404).send("Request not found.");

    if (r.status === "submitted") {
      r.status = "ordered";
      r.orderedAt = new Date().toISOString();
      await sendOrderedEmail(r);
    }

    res.send(renderLayout(
      "Marked ordered",
      `
      <div class="panel">
        <div class="panel-head">
          <h2>Request marked as ordered</h2>
          <p>The requestor has been notified.</p>
        </div>
        <div class="panel-body">
          ${renderSummary(r)}
          <div class="actions">
            <a class="btn btn-success" href="/received/${r.receivedToken}">Mark received</a>
            <a class="btn btn-secondary" href="/dashboard">Open dashboard</a>
          </div>
        </div>
      </div>`
    ));
  } catch (error) {
    console.error(error);
    res.status(500).send("Unable to mark request as ordered.");
  }
});

app.get("/received/:token", async (req, res) => {
  try {
    const r = [...requests.values()].find((x) => x.receivedToken === req.params.token);
    if (!r) return res.status(404).send("Request not found.");

    if (r.status !== "received") {
      r.status = "received";
      r.receivedAt = new Date().toISOString();
      await sendReceivedEmail(r);
    }

    res.send(renderLayout(
      "Marked received",
      `
      <div class="panel">
        <div class="panel-head">
          <h2>Request marked as received</h2>
          <p>The workflow is now complete and the requestor has been notified.</p>
        </div>
        <div class="panel-body">
          ${renderSummary(r)}
          <div class="actions">
            <a class="btn btn-secondary" href="/dashboard">Open dashboard</a>
          </div>
        </div>
      </div>`
    ));
  } catch (error) {
    console.error(error);
    res.status(500).send("Unable to mark request as received.");
  }
});

app.listen(port, () => {
  console.log(`Running on ${appBaseUrl}`);
});
