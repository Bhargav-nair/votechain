/**
 * solidity-coverage configuration.
 * The Hardhat optimizer is disabled during coverage runs by the plugin itself; `configureYulOptimizer`
 * keeps instrumented bytecode inside the size limit for larger contracts.
 */
module.exports = {
  skipFiles: [],
  configureYulOptimizer: true,
  mocha: {
    timeout: 200000,
  },
};
