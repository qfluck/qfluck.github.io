const DIFF_NAMES = {
  easy: '入门',
  simple: '简单',
  medium: '中等',
  hard: '困难',
  expert: '专家'
}

Page({
  data: {
    stats: null,
    winRate: '0%',
    formatTime: null
  },

  onShow() {
    this.loadStats()
  },

  loadStats() {
    try {
      const stats = wx.getStorageSync('sudoku_stats') || {
        totalGames: 0,
        wins: 0,
        bestTimes: {},
        byDifficulty: {},
        streak: 0,
        bestStreak: 0
      }
      const winRate = stats.totalGames > 0
        ? Math.round((stats.wins / stats.totalGames) * 100) + '%'
        : '--'

      this.setData({
        stats,
        winRate,
        formatTime: this.formatSeconds
      })

      if (stats.totalGames === 0) {
        this.setData({ stats: null })
      }
    } catch (e) {
      console.error('加载统计失败', e)
    }
  },

  formatSeconds(seconds) {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return m + '分' + String(s).padStart(2, '0') + '秒'
  },

  getBestTime(diff) {
    const stats = this.data.stats
    if (!stats || !stats.bestTimes || !stats.bestTimes[diff]) return '--'
    return this.formatSeconds(stats.bestTimes[diff])
  },

  getGamesCount(diff) {
    const stats = this.data.stats
    if (!stats || !stats.byDifficulty) return 0
    return stats.byDifficulty[diff] || 0
  },

  clearStats() {
    wx.showModal({
      title: '确认',
      content: '确定要清空所有统计数据吗？',
      success: (res) => {
        if (res.confirm) {
          try {
            wx.removeStorageSync('sudoku_stats')
            this.setData({ stats: null, winRate: '--' })
            wx.showToast({ title: '已清空', icon: 'success' })
          } catch (e) {
            console.error(e)
          }
        }
      }
    })
  },

  goBack() {
    wx.navigateBack()
  }
})
