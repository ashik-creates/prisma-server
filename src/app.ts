import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import apiRouter from "./routes";

const app = express();

app.use(cors());
app.use(express.json());
app.use(cookieParser());

app.use(express.urlencoded({ extended: true }));


app.use("/api", apiRouter);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "API is running",
  });
});

export default app;