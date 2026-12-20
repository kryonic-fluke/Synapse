import serverless from "serverless-http";
import { app as apiRoutes, connectToDatabase } from "../src/index";
import { APIGatewayProxyEvent, Context } from "aws-lambda";
import express from "express";

const app = express();
app.use("/api", apiRoutes);

const serverlessHandler = serverless(app);

export const handler = async (
  event: APIGatewayProxyEvent,
  context: Context
) => {
  context.callbackWaitsForEmptyEventLoop = false;
  await connectToDatabase();
  return serverlessHandler(event, context);
};
