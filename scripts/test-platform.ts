import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import * as session from "../src/app/api/v1/admin/session/route";
import { GET as overview } from "../src/app/api/v1/admin/overview/route";
import { POST as register } from "../src/app/api/v1/auth/register/route";
import { POST as login } from "../src/app/api/v1/auth/login/route";
import { POST as logout } from "../src/app/api/v1/auth/logout/route";
import { GET as me } from "../src/app/api/v1/auth/me/route";

const origin = "https://test.invalid";
function req(method: string, data?: object, cookie = "", agent = "Browser") {
  return new Request(origin, { method, headers: { host:"test.invalid", origin, cookie, "user-agent": agent }, body: JSON.stringify(data) });
}
async function test() {
  const url = new URL(process.env.DATABASE_URL!);
  assert.equal(url.hostname,"127.0.0.1");
  assert.equal(url.pathname,"/hf_verify","Use an isolated local hf_verify database");
  const email = randomUUID()+"@example.invalid";
  const admin = { email, password: randomUUID() };
  const client = { email, password: randomUUID() };
  await db.platformAdmin.create({data:{ email, name:"Test", passwordHash:await hashPassword(admin.password) }});
  const registered = await register(req("POST",{name:"Test Client",...client}));
  assert.equal(registered.status,201);
  const c = registered.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await login(req("POST",admin))).status,401);
  assert.equal((await session.POST(req("POST",client))).status,401);
  assert.equal((await session.POST(req("POST",admin,"","HisaabFlowClient"))).status,403);
  const auth = await session.POST(req("POST",admin));
  assert.equal(auth.status,200);
  const a = auth.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await overview(req("GET",undefined,c))).status,401);
  assert.equal((await me(req("GET",undefined,a))).status,401);
  const both = c+"; "+a;
  assert.equal((await overview(req("GET",undefined,both))).status,200);
  assert.equal((await me(req("GET",undefined,both))).status,200);
  await session.DELETE(req("DELETE",undefined,both));
  assert.equal((await overview(req("GET",undefined,a))).status,401);
  assert.equal((await me(req("GET",undefined,c))).status,200);
  const b=(await session.POST(req("POST",admin))).headers.get("set-cookie")!.split(";")[0];
  await logout(req("POST",{},c+"; "+b));
  assert.equal((await overview(req("GET",undefined,b))).status,200);
  assert.equal((await me(req("GET",undefined,c))).status,401);
  assert.equal((await session.PATCH(req("PATCH",{currentPassword:admin.password,newPassword:randomUUID()},b))).status,200);
  assert.equal((await overview(req("GET",undefined,b))).status,401);
  assert.equal((await login(req("POST",client))).status,200);
  console.log("Platform and client isolation checks passed");
}
test().finally(()=>db.$disconnect());
