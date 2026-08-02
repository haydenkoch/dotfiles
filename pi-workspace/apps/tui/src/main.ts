#!/usr/bin/env node
import React from "react";
import { render } from "ink";
import { loadConfig } from "@pi-workspace/config";
import { App } from "./app.js";
const config = loadConfig();
const instance = render(
	React.createElement(App, { socketPath: config.socket_path }),
	{ exitOnCtrlC: true, patchConsole: true },
);
await instance.waitUntilExit();
