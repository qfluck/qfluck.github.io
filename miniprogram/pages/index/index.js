Page({
  data: {
    currentDiff: 'medium',
    diffList: [
      { diff: 'easy', name: '入门', star: '⭐', desc: '35个空格，新手友好，轻松上手' },
      { diff: 'simple', name: '简单', star: '⭐⭐', desc: '45个空格，基础练习，休闲娱乐' },
      { diff: 'medium', name: '中等', star: '⭐⭐⭐', desc: '55个空格，标准难度，日常挑战' },
      { diff: 'hard', name: '困难', star: '⭐⭐⭐⭐', desc: '60个空格，高手进阶，逻辑考验' },
      { diff: 'expert', name: '专家', star: '⭐⭐⭐⭐⭐', desc: '64个空格，极限挑战，骨灰级玩家' }
    ]
  },

  selectDiff(e) {
    const diff = e.currentTarget.dataset.diff
    this.setData({
      currentDiff: diff
    })
  },

  startGame() {
    wx.navigateTo({
      url: `/pages/game/game?diff=${this.data.currentDiff}`
    })
  },

  goStats() {
    wx.navigateTo({
      url: '/pages/stats/stats'
    })
  }
})
