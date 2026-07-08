import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const EMAIL = process.env.ADMIN_EMAIL ?? "toppingcourier.ca@gmail.com";
const PASSWORD = process.env.ADMIN_PASSWORD;
const NAME = process.env.ADMIN_NAME ?? "Barzin Topping";
const LEGACY_ADMIN_EMAIL = "admin@toppingcourier.ca";

async function upsertAdmin() {
  if (!PASSWORD) {
    console.error("ADMIN_PASSWORD must be set in .env");
    process.exit(1);
  }
  console.log("Upserting admin user:", EMAIL);

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const [existing] = await db.select().from(usersTable).where(eq(usersTable.email, EMAIL));

  if (existing) {
    const [user] = await db
      .update(usersTable)
      .set({ name: NAME, passwordHash, role: "CEO", isActive: true })
      .where(eq(usersTable.id, existing.id))
      .returning();
    console.log("Admin user updated:", user.email, "| Role:", user.role);
  } else {
    const [user] = await db
      .insert(usersTable)
      .values({
        email: EMAIL,
        name: NAME,
        passwordHash,
        role: "CEO",
        slug: "barzin",
        isActive: true,
      })
      .returning();
    console.log("Admin user created:", user.email, "| Role:", user.role);
  }

  const [legacy] = await db.select().from(usersTable).where(eq(usersTable.email, LEGACY_ADMIN_EMAIL));
  if (legacy?.isActive) {
    await db.update(usersTable).set({ isActive: false }).where(eq(usersTable.id, legacy.id));
    console.log("Legacy demo admin deactivated:", LEGACY_ADMIN_EMAIL);
  }

  console.log("\nLogin credentials:");
  console.log("  Email   :", EMAIL);
  console.log("  Password: (from ADMIN_PASSWORD env)");
  process.exit(0);
}

upsertAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
