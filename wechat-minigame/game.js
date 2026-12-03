// 微信小游戏唯一入口：先初始化无 DOM 适配层，再启动 3D 圣诞树工坊
require('./src/wx-adapter.js');
const { startGame } = require('./src/main.js');

startGame();
