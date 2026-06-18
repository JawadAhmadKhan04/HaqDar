import { Router, type IRouter } from "express";
import healthRouter from "./health";
import legalRouter from "./legal";
import ttsRouter from "./tts";
import sttRouter from "./stt";
import sosRouter from "./sos";

const router: IRouter = Router();

router.use(healthRouter);
router.use(legalRouter);
router.use(ttsRouter);
router.use(sttRouter);
router.use(sosRouter);

export default router;
