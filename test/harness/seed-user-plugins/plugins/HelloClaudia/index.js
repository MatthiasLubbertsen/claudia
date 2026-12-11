const { ClaudiaPlugin } = require('claudia');
module.exports = class HelloClaudia extends ClaudiaPlugin {
  start() {
    document.documentElement.dataset.hello = this.config.greeting;
    this.api.toast(this.config.greeting, { timeoutMs: 0 });
    this.log('started in', location.href);
  }
  stop() { delete document.documentElement.dataset.hello; }
};
