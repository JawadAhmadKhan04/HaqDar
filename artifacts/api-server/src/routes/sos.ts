import { Router } from "express";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const router = Router();

const sns = new SNSClient({
  region: process.env.AWS_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

router.post("/sos/send", async (req, res) => {
  const { to, message } = req.body as { to?: string; message?: string };

  if (!to || !message) {
    res.status(400).json({ error: "Missing 'to' or 'message'" });
    return;
  }

  const phone = to.startsWith("+") ? to : `+${to}`;

  try {
    await sns.send(
      new PublishCommand({
        PhoneNumber: phone,
        Message: message,
        MessageAttributes: {
          "AWS.SNS.SMS.SMSType": {
            DataType: "String",
            StringValue: "Transactional",
          },
        },
      })
    );
    res.json({ ok: true });
  } catch (err: any) {
    req.log.error({ err }, "SNS send failed");
    res.status(500).json({ error: err?.message ?? "Failed to send SMS" });
  }
});

export default router;
