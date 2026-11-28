const DIFF = {
  easy: { holes: 35, name: '入门' },
  simple: { holes: 45, name: '简单' },
  medium: { holes: 55, name: '中等' },
  hard: { holes: 60, name: '困难' },
  expert: { holes: 64, name: '专家' }
}

Page({
  data: {
    board: [],
    solution: [],
    fixedBoard: [],
    history: [],
    redoStack: [],
    timer: '00:00',
    seconds: 0,
    timerInterval: null,
    activeCell: null,
    candidateText: '候选答案：点击空白格查看',
    showAutoFill: false,
    errorCells: [],
    showTip: false,
    tipText: '',
    showCollectModal: false,
    collectList: [],
    noteMode: false,
    notes: [],
    conflictCells: [],
    sameNumCells: [],
    hintsUsed: 0,
    gameCompleted: false,
    diffNames: {
      easy: { name: '入门' },
      simple: { name: '简单' },
      medium: { name: '中等' },
      hard: { name: '困难' },
      expert: { name: '专家' }
    },
    currentDiff: 'medium'
  },

  onLoad(options) {
    const diff = options.diff || 'medium'
    this.setData({
      currentDiff: diff
    })
    this.initGame(diff)
  },

  onUnload() {
    if (this.data.timerInterval) {
      clearInterval(this.data.timerInterval)
    }
  },

  onHide() {
    if (this.data.timerInterval) {
      clearInterval(this.data.timerInterval)
    }
  },

  onShow() {
    if (this.data.seconds > 0 && this.data.timerInterval === null) {
      this.startTimer()
    }
  },

  generateSolution() {
    const grid = Array.from({ length: 9 }, () => Array(9).fill(0))
    this.fillGrid(grid)
    return grid
  },

  fillGrid(grid) {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (grid[r][c] === 0) {
          const nums = this.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])
          for (const n of nums) {
            if (this.isValid(grid, r, c, n)) {
              grid[r][c] = n
              if (this.fillGrid(grid)) return true
              grid[r][c] = 0
            }
          }
          return false
        }
      }
    }
    return true
  },

  isValid(grid, r, c, n) {
    for (let i = 0; i < 9; i++) {
      if (grid[r][i] === n || grid[i][c] === n) return false
    }
    const x = Math.floor(r / 3) * 3
    const y = Math.floor(c / 3) * 3
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (grid[x + i][y + j] === n) return false
      }
    }
    return true
  },

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const temp = arr[i]
      arr[i] = arr[j]
      arr[j] = temp
    }
    return arr
  },

  generatePuzzle(sol, diff) {
    const g = JSON.parse(JSON.stringify(sol))
    const h = DIFF[diff].holes
    let c = 0
    while (c < h) {
      const r = Math.floor(Math.random() * 9)
      const co = Math.floor(Math.random() * 9)
      if (g[r][co] !== 0) {
        g[r][co] = 0
        c++
      }
    }
    return g
  },

  getCandidates(r, c) {
    if (this.data.fixedBoard[r][c] !== 0) return []
    const arr = []
    for (let n = 1; n <= 9; n++) {
      if (this.isValid(this.data.board, r, c, n)) arr.push(n)
    }
    return arr
  },

  getCellClass(r, c) {
    if (this.data.fixedBoard[r][c] !== 0) return 'cell-fixed'
    const length = this.getCandidates(r, c).length
    if (length === 1) return 'cell-easy'
    if (length <= 3) return 'cell-medium'
    return 'cell-hard'
  },

  initGame(diff) {
    if (this.data.timerInterval) {
      clearInterval(this.data.timerInterval)
    }

    const solution = this.generateSolution()
    const fixedBoard = this.generatePuzzle(solution, diff)
    const board = JSON.parse(JSON.stringify(fixedBoard))

    this.setData({
      solution,
      fixedBoard,
      board,
      history: [],
      redoStack: [],
      seconds: 0,
      timer: '00:00',
      activeCell: null,
      candidateText: '候选答案：点击空白格查看',
      showAutoFill: false,
      errorCells: [],
      notes: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [])),
      conflictCells: Array.from({ length: 9 }, () => Array(9).fill(false)),
      sameNumCells: Array.from({ length: 9 }, () => Array(9).fill(false)),
      noteMode: false,
      hintsUsed: 0,
      gameCompleted: false,
      currentDiff: diff,
      timerInterval: null
    })

    this.startTimer()
  },

  startTimer() {
    const interval = setInterval(() => {
      const newSeconds = this.data.seconds + 1
      this.setData({
        seconds: newSeconds,
        timer: this.formatTime(newSeconds)
      })
    }, 1000)
    this.setData({
      timerInterval: interval
    })
  },

  formatTime(seconds) {
    const m = String(Math.floor(seconds / 60)).padStart(2, '0')
    const s = String(seconds % 60).padStart(2, '0')
    return `${m}:${s}`
  },

  selectCell(e) {
    const r = parseInt(e.currentTarget.dataset.r)
    const c = parseInt(e.currentTarget.dataset.c)

    this.setData({ activeCell: { r, c } })
    this.updateSameNumHighlight(r, c)

    if (this.data.fixedBoard[r][c] !== 0) {
      const statusText = this.data.noteMode ? '笔记模式（选中固定数字）' : '固定数字，不可修改'
      this.setData({ candidateText: statusText })
      return
    }

    const can = this.getCandidates(r, c).slice(0, 5)
    const noteText = this.data.noteMode ? '【笔记模式】' : ''
    const candidateText = can.length > 0 ? `${noteText}候选：${can.join(' ')}` : `${noteText}候选：无`

    this.setData({ candidateText })
  },

  inputNumber(e) {
    const num = parseInt(e.currentTarget.dataset.num)
    if (!this.data.activeCell) {
      this.showTip('请先选择一个空白格子')
      return
    }
    if (this.data.gameCompleted) return

    const { r, c } = this.data.activeCell
    if (this.data.fixedBoard[r][c] !== 0) return

    // 笔记模式：切换候选数字标记
    if (this.data.noteMode) {
      if (num === 0) {
        const newNotes = JSON.parse(JSON.stringify(this.data.notes))
        newNotes[r][c] = []
        this.setData({ notes: newNotes })
        return
      }
      const newNotes = JSON.parse(JSON.stringify(this.data.notes))
      const cellNotes = newNotes[r][c]
      const idx = cellNotes.indexOf(num)
      if (idx > -1) {
        cellNotes.splice(idx, 1)
      } else if (num > 0) {
        cellNotes.push(num)
        cellNotes.sort((a, b) => a - b)
      }
      this.setData({ notes: newNotes })
      return
    }

    // 普通模式：填入数字
    const newHistory = [...this.data.history, { r, c, val: this.data.board[r][c] }]
    const newBoard = JSON.parse(JSON.stringify(this.data.board))
    newBoard[r][c] = num

    const newNotes = JSON.parse(JSON.stringify(this.data.notes))
    newNotes[r][c] = []

    this.setData({
      board: newBoard,
      history: newHistory,
      redoStack: [],
      notes: newNotes
    })

    this.updateConflicts()
    this.updateSameNumHighlight(r, c)
  },

  newGame() {
    this.saveStats(false)
    this.initGame(this.data.currentDiff)
  },

  checkAnswer() {
    let isFull = true
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.data.board[r][c] === 0) {
          isFull = false
          break
        }
      }
    }

    if (!isFull) {
      this.showTip('请填满所有空格后再检查！')
      return
    }

    const errorCells = Array.from({ length: 9 }, () => Array(9).fill(false))
    let hasError = false
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.data.board[r][c] !== this.data.solution[r][c] && this.data.fixedBoard[r][c] === 0) {
          errorCells[r][c] = true
          hasError = true
        }
      }
    }

    this.setData({ errorCells })

    if (hasError) {
      this.showTip('答案错误，错误格子已标红！\n可点击自动填充查看答案')
      this.setData({ showAutoFill: true })
    } else {
      clearInterval(this.data.timerInterval)
      this.setData({
        timerInterval: null,
        gameCompleted: true
      })
      this.saveStats(true)
      wx.vibrateShort({ type: 'heavy' })
      this.showTip(`🎉 恭喜通关！\n用时：${this.data.timer}`)
    }
  },

  undo() {
    if (this.data.history.length === 0) {
      this.showTip('无可撤销操作')
      return
    }

    const newHistory = [...this.data.history]
    const last = newHistory.pop()
    const newRedoStack = [...this.data.redoStack, last]
    const newBoard = JSON.parse(JSON.stringify(this.data.board))
    newBoard[last.r][last.c] = last.val

    this.setData({
      board: newBoard,
      history: newHistory,
      redoStack: newRedoStack,
      errorCells: [],
      showAutoFill: false,
      conflictCells: [],
      sameNumCells: []
    })

    this.updateConflicts()
  },

  redo() {
    if (this.data.redoStack.length === 0) {
      this.showTip('无可重做操作')
      return
    }

    const newRedoStack = [...this.data.redoStack]
    const last = newRedoStack.pop()
    const newHistory = [...this.data.history, last]
    const newBoard = JSON.parse(JSON.stringify(this.data.board))
    newBoard[last.r][last.c] = last.val

    this.setData({
      board: newBoard,
      history: newHistory,
      redoStack: newRedoStack,
      errorCells: [],
      showAutoFill: false,
      conflictCells: [],
      sameNumCells: []
    })

    this.updateConflicts()
  },

  clearBoard() {
    const newBoard = JSON.parse(JSON.stringify(this.data.fixedBoard))
    this.setData({
      board: newBoard,
      history: [],
      redoStack: [],
      showAutoFill: false,
      errorCells: [],
      notes: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [])),
      conflictCells: [],
      sameNumCells: [],
      activeCell: null,
      candidateText: '已清空，点击空白格查看候选'
    })
  },

  autoFill() {
    const newBoard = JSON.parse(JSON.stringify(this.data.solution))
    this.setData({
      board: newBoard
    })
    this.checkAnswer()
  },

  saveCollect() {
    try {
      const list = wx.getStorageSync('sudoku') || []
      const id = JSON.stringify(this.data.solution)
      
      if (list.some(item => item.id === id)) {
        this.showTip('已收藏本局游戏！')
        return
      }

      const time = new Date().toLocaleString()
      list.push({
        id,
        time,
        diff: this.data.currentDiff,
        board: this.data.board,
        solution: this.data.solution,
        fixedBoard: this.data.fixedBoard,
        sec: this.data.seconds
      })

      wx.setStorageSync('sudoku', list)
      this.showTip('✅ 收藏成功！')
    } catch (e) {
      console.error(e)
      this.showTip('收藏失败')
    }
  },

  showCollect() {
    try {
      const list = wx.getStorageSync('sudoku') || []
      this.setData({
        collectList: list,
        showCollectModal: true
      })
    } catch (e) {
      console.error(e)
    }
  },

  closeCollect() {
    this.setData({
      showCollectModal: false
    })
  },

  loadCollect(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    try {
      const list = wx.getStorageSync('sudoku') || []
      const item = list[index]
      
      if (this.data.timerInterval) {
        clearInterval(this.data.timerInterval)
      }

      this.setData({
        board: item.board,
        solution: item.solution,
        fixedBoard: item.fixedBoard,
        seconds: item.sec,
        timer: this.formatTime(item.sec),
        currentDiff: item.diff,
        history: [],
        redoStack: [],
        activeCell: null,
        candidateText: '候选答案：点击空白格查看',
        showAutoFill: false,
        errorCells: [],
        notes: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [])),
        conflictCells: Array.from({ length: 9 }, () => Array(9).fill(false)),
        sameNumCells: Array.from({ length: 9 }, () => Array(9).fill(false)),
        noteMode: false,
        hintsUsed: 0,
        gameCompleted: false,
        showCollectModal: false,
        timerInterval: null
      })

      this.startTimer()
      this.showTip('已加载收藏游戏！')
    } catch (e) {
      console.error(e)
      this.showTip('加载失败')
    }
  },

  delCollect(e) {
    const index = parseInt(e.currentTarget.dataset.index)
    try {
      const list = wx.getStorageSync('sudoku') || []
      list.splice(index, 1)
      wx.setStorageSync('sudoku', list)
      
      this.setData({
        collectList: list
      })
      
      this.showTip('删除成功！')
    } catch (e) {
      console.error(e)
      this.showTip('删除失败')
    }
  },

  toggleNoteMode() {
    const newMode = !this.data.noteMode
    this.setData({ noteMode: newMode })
    if (newMode) {
      this.setData({ candidateText: '【笔记模式】点击数字添加/移除候选标记' })
      wx.vibrateShort({ type: 'light' })
    } else {
      this.setData({ candidateText: '候选答案：点击空白格查看' })
    }
  },

  useHint() {
    if (this.data.gameCompleted) return

    const emptyCells = []
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.data.board[r][c] === 0) {
          emptyCells.push({ r, c })
        }
      }
    }

    if (emptyCells.length === 0) {
      this.showTip('没有空格可提示')
      return
    }

    const idx = Math.floor(Math.random() * emptyCells.length)
    const { r, c } = emptyCells[idx]
    const correctNum = this.data.solution[r][c]

    const newHistory = [...this.data.history, { r, c, val: 0 }]
    const newBoard = JSON.parse(JSON.stringify(this.data.board))
    newBoard[r][c] = correctNum

    const newNotes = JSON.parse(JSON.stringify(this.data.notes))
    newNotes[r][c] = []

    const newHintsUsed = this.data.hintsUsed + 1

    this.setData({
      board: newBoard,
      history: newHistory,
      redoStack: [],
      notes: newNotes,
      hintsUsed: newHintsUsed,
      activeCell: { r, c }
    })

    this.updateConflicts()
    this.updateSameNumHighlight(r, c)
    wx.vibrateShort({ type: 'medium' })
    this.showTip('提示：第' + (r + 1) + '行第' + (c + 1) + '列填入 ' + correctNum)
  },

  updateConflicts() {
    const conflictCells = Array.from({ length: 9 }, () => Array(9).fill(false))
    const board = this.data.board

    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (board[r][c] === 0) continue
        const n = board[r][c]
        for (let i = 0; i < 9; i++) {
          if (i !== c && board[r][i] === n) {
            conflictCells[r][c] = true
            conflictCells[r][i] = true
          }
          if (i !== r && board[i][c] === n) {
            conflictCells[r][c] = true
            conflictCells[i][c] = true
          }
        }
        const x = Math.floor(r / 3) * 3
        const y = Math.floor(c / 3) * 3
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) {
            if ((x + i !== r || y + j !== c) && board[x + i][y + j] === n) {
              conflictCells[r][c] = true
              conflictCells[x + i][y + j] = true
            }
          }
        }
      }
    }

    this.setData({ conflictCells })
  },

  updateSameNumHighlight(r, c) {
    const num = this.data.board[r][c]
    const sameNumCells = Array.from({ length: 9 }, () => Array(9).fill(false))

    if (num !== 0) {
      for (let i = 0; i < 9; i++) {
        for (let j = 0; j < 9; j++) {
          if (this.data.board[i][j] === num) {
            sameNumCells[i][j] = true
          }
        }
      }
    }

    this.setData({ sameNumCells })
  },

  saveStats(won) {
    try {
      const stats = wx.getStorageSync('sudoku_stats') || {
        totalGames: 0,
        wins: 0,
        bestTimes: {},
        byDifficulty: {},
        streak: 0,
        bestStreak: 0
      }
      const diff = this.data.currentDiff
      stats.totalGames = (stats.totalGames || 0) + 1
      stats.byDifficulty = stats.byDifficulty || {}
      stats.byDifficulty[diff] = (stats.byDifficulty[diff] || 0) + 1

      if (won) {
        stats.wins = (stats.wins || 0) + 1
        stats.streak = (stats.streak || 0) + 1
        stats.bestStreak = Math.max(stats.bestStreak || 0, stats.streak)
        stats.bestTimes = stats.bestTimes || {}
        if (!stats.bestTimes[diff] || this.data.seconds < stats.bestTimes[diff]) {
          stats.bestTimes[diff] = this.data.seconds
        }
      } else {
        stats.streak = 0
      }

      wx.setStorageSync('sudoku_stats', stats)
    } catch (e) {
      console.error('保存统计失败', e)
    }
  },

  showTip(text) {
    this.setData({
      tipText: text,
      showTip: true
    })
  },

  closeTip() {
    this.setData({
      showTip: false
    })
  }
})
