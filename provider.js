require("dotenv").config();
const { ethers } = require("ethers");

const providers = [];

if (process.env.RPC_URL_1)
  providers.push(new ethers.providers.JsonRpcProvider(process.env.RPC_URL_1));

if (process.env.RPC_URL_2)
  providers.push(new ethers.providers.JsonRpcProvider(process.env.RPC_URL_2));

if (process.env.RPC_URL_3)
  providers.push(new ethers.providers.JsonRpcProvider(process.env.RPC_URL_3));

const provider = new ethers.providers.FallbackProvider(providers);

module.exports = provider;
