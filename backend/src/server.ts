import app from "./app";
import config from "./app/config";
import { deleteUnvarifiedDoctors } from "./app/lib/cron";
import { transporter } from "./app/lib/nodemailer";
import { prisma } from "./app/lib/prisma";
import { redisClient } from "./app/lib/redis";
import { seedDoctor, seedSuperadmin, seedTesterAdmin } from "./app/utils/seed";

const PORT = config.port;

const main = async () => {
	try {
		await prisma.$connect();
		console.log("Connected to the database successfully.");
		await redisClient.connect();
		console.log("Redis connected succesfully");
		await transporter.verify();
		console.log("SMTP transporter verified successfully.");

		await deleteUnvarifiedDoctors()
		console.log("Unvarified doctos delete");

		await seedSuperadmin();
		await seedDoctor();
		await seedTesterAdmin();
		app.listen(PORT, () => {
			console.log(`Server is running on port ${PORT}`);
		});
	} catch (error) {
		console.error("Error starting the server:", error);
		await prisma.$disconnect();
		process.exit(1);
	}
};

main();
