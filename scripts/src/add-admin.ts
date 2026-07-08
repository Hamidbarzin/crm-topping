import { db, usersTable } from "@workspace/db";
import bcrypt from "bcryptjs";

const EMAIL = "toppingcourier.ca@gmail.com";
const PASSWORD = "Barzin5758@";
const NAME = "Barzin Topping";

async function addAdmin() {
  console.log("Checking for admin user:", EMAIL);

  const allUsers = await db.select().from(usersTable);
  const existing = allUsers.find(u => u.email === EMAIL);

  if (existing) {
    console.log("User already exists:");
    console.log("  Email:", existing.email, "| Role:", existing.role, "| Active:", existing.isActive);
    console.log("  To change role/status, use the Admin Panel at /permissions after logging in.");
  } else {
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    const [user] = await db.insert(usersTable).values({
      email: EMAIL,
      name: NAME,
      passwordHash,
      role: "Admin",
      isActive: true,
    } as typeof usersTable.$inferInsert).returning();
    console.log("Admin user created successfully!");
    console.log("  Email:", user.email, "| Role:", user.role, "| Active:", user.isActive);
  }

  console.log("\nLogin credentials:");
  console.log("  Email   :", EMAIL);
  console.log("  Password:", PASSWORD);
  process.exit(0);
}

addAdmin().catch(err => { console.error(err); process.exit(1); });
