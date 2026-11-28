class VirtualTable {
  constructor(options) {
    this.options = {
      container: '',
      columns: [],
      data: [],
      rowHeight: 40,
      overscan: 3,
      stripe: false,
      contextMenu: [],
      onSelectionChange: () => {},
      ...options
    };

    this.state = {
      sourceData: [...this.options.data],
      data: [...this.options.data],
      columns: this.options.columns,
      leafColumns: [], // 叶子列（最终列）
      leafColCount: 0,
      scrollTop: 0,
      startIndex: 0,
      endIndex: 0,
      sortProp: '',
      sortOrder: '',
      selectedIds: new Set(),
      isAllSelected: false,
      isIndeterminate: false,
      currentEditCell: null
    };

    this.dom = {};
    this._init();
  }

  _init() {
    const container = document.querySelector(this.options.container);
    if (!container) throw new Error('表格容器不存在');
    this.dom.container = container;
    container.classList.add('vt-container');

    // 计算叶子列、多级表头
    this._calcLeafColumns();
    // 渲染基础表格结构
    this._renderBaseTable();
    // 渲染多级表头
    this._renderHeader();
    // 计算初始可见范围
    this._calcVisibleRange();
    // 渲染表体
    this._renderBody();
    // 绑定滚动事件
    this._bindScroll();
    // 绑定列宽拖拽
    this._bindColumnResize();
    // 绑定右键菜单
    this._bindContextMenu();
    // 绑定单元格编辑
    this._bindCellEdit();
  }

  // ========== 多级表头：计算叶子列 ==========
  _calcLeafColumns() {
    const leaves = [];
    const traverse = (cols) => {
      cols.forEach(col => {
        if (col.children) {
          traverse(col.children);
        } else {
          leaves.push(col);
        }
      });
    };
    traverse(this.state.columns);
    this.state.leafColumns = leaves;
    this.state.leafColCount = leaves.length;
  }

  // ========== 渲染基础表格结构 ==========
  _renderBaseTable() {
    const table = document.createElement('table');
    table.className = 'vt-table';
    
    const thead = document.createElement('thead');
    const tbody = document.createElement('tbody');

    // 顶部占位行
    const topPhantom = document.createElement('tr');
    topPhantom.className = 'vt-phantom vt-phantom-top';
    const topTd = document.createElement('td');
    topTd.colSpan = this.state.leafColCount;
    topPhantom.appendChild(topTd);

    // 底部占位行
    const bottomPhantom = document.createElement('tr');
    bottomPhantom.className = 'vt-phantom vt-phantom-bottom';
    const bottomTd = document.createElement('td');
    bottomTd.colSpan = this.state.leafColCount;
    bottomPhantom.appendChild(bottomTd);

    tbody.appendChild(topPhantom);
    tbody.appendChild(bottomPhantom);

    table.appendChild(thead);
    table.appendChild(tbody);

    this.dom.table = table;
    this.dom.thead = thead;
    this.dom.tbody = tbody;
    this.dom.topPhantom = topPhantom;
    this.dom.bottomPhantom = bottomPhantom;

    this.dom.container.appendChild(table);
  }

  // ========== 渲染多级表头（递归） ==========
  _renderHeader() {
    const rows = [];
    this._buildHeaderRows(this.state.columns, 0, rows);

    rows.forEach(rowData => {
      const tr = document.createElement('tr');
      rowData.forEach(col => {
        const th = document.createElement('th');
        th.style.width = `${col.width}px`;
        th.dataset.prop = col.prop || col.type || '';
        th.colSpan = col.colspan || 1;
        th.rowSpan = col.rowspan || 1;

        if (col.fixed === 'left') th.classList.add('fixed-left');

        // 选择列
        if (col.type === 'selection') {
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'vt-checkbox';
          checkbox.addEventListener('change', e => this._handleSelectAll(e.target.checked));
          th.appendChild(checkbox);
        } else {
          th.textContent = col.label;
          // 排序
          if (col.sortable) {
            th.classList.add('sortable');
            const arrow = document.createElement('span');
            arrow.className = 'sort-arrow';
            arrow.textContent = '↕';
            th.appendChild(arrow);
            th.addEventListener('click', () => this._handleSort(col.prop));
          }
        }

        // 列宽拖拽手柄
        const handle = document.createElement('div');
        handle.className = 'col-resize-handle';
        th.appendChild(handle);
        tr.appendChild(th);
      });
      this.dom.thead.appendChild(tr);
    });
  }

  _buildHeaderRows(cols, level, rows) {
    if (!rows[level]) rows[level] = [];
    const maxDepth = this._getMaxDepth(cols);

    cols.forEach(col => {
      if (col.children) {
        const colspan = this._getLeafCount(col);
        rows[level].push({
          label: col.label,
          colspan: colspan,
          rowspan: 1,
          width: col.width || colspan * 100,
          fixed: col.fixed
        });
        this._buildHeaderRows(col.children, level + 1, rows);
      } else {
        rows[level].push({
          label: col.label,
          prop: col.prop,
          type: col.type,
          sortable: col.sortable,
          width: col.width,
          fixed: col.fixed,
          colspan: 1,
          rowspan: maxDepth - level
        });
      }
    });
  }

  _getLeafCount(col) {
    if (!col.children) return 1;
    return col.children.reduce((sum, c) => sum + this._getLeafCount(c), 0);
  }

  _getMaxDepth(cols) {
    let max = 1;
    cols.forEach(col => {
      if (col.children) {
        const d = 1 + this._getMaxDepth(col.children);
        if (d > max) max = d;
      }
    });
    return max;
  }

  // ========== 计算可见范围 ==========
  _calcVisibleRange() {
    const { scrollTop, clientHeight } = this.dom.container;
    const { rowHeight, overscan } = this.options;
    const total = this.state.data.length;

    let start = Math.floor(scrollTop / rowHeight) - overscan;
    start = Math.max(0, start);

    let end = Math.ceil((scrollTop + clientHeight) / rowHeight) + overscan;
    end = Math.min(total, end);

    this.state.startIndex = start;
    this.state.endIndex = end;
    this.state.scrollTop = scrollTop;
  }

  // ========== 渲染表体可见行 ==========
  _renderBody() {
    const { startIndex, endIndex, data, leafColumns } = this.state;
    const { rowHeight, stripe } = this.options;
    const visibleData = data.slice(startIndex, endIndex);

    // 更新占位行高度
    this.dom.topPhantom.querySelector('td').style.height = `${startIndex * rowHeight}px`;
    this.dom.bottomPhantom.querySelector('td').style.height = `${(data.length - endIndex) * rowHeight}px`;

    // 移除旧数据行（保留占位行）
    const oldRows = this.dom.tbody.querySelectorAll('tr:not(.vt-phantom)');
    oldRows.forEach(row => row.remove());

    // 渲染可见行
    const fragment = document.createDocumentFragment();
    visibleData.forEach((row, idx) => {
      const tr = document.createElement('tr');
      const realIndex = startIndex + idx;

      if (stripe && realIndex % 2 === 1) {
        tr.classList.add('stripe');
      }
      tr.dataset.index = realIndex;

      leafColumns.forEach(col => {
        const td = document.createElement('td');
        td.style.width = `${col.width}px`;
        td.dataset.prop = col.prop || col.type;

        if (col.fixed === 'left') {
          td.classList.add('fixed-left');
        }

        if (col.type === 'selection') {
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'vt-checkbox';
          checkbox.checked = this.state.selectedIds.has(row.id);
          checkbox.addEventListener('change', e => {
            this._handleRowSelect(row.id, e.target.checked);
          });
          td.appendChild(checkbox);
        } else {
          td.textContent = row[col.prop] ?? '';
          // 双击编辑
          td.addEventListener('dblclick', () => {
            this._startEditCell(td, row, col.prop);
          });
        }

        tr.appendChild(td);
      });

      fragment.appendChild(tr);
    });

    // 插入到底部占位行之前
    this.dom.tbody.insertBefore(fragment, this.dom.bottomPhantom);

    // 空状态
    if (data.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'vt-empty';
      empty.textContent = '暂无数据';
      this.dom.container.appendChild(empty);
    } else {
      const empty = this.dom.container.querySelector('.vt-empty');
      empty?.remove();
    }
  }

  // ========== 滚动事件优化 ==========
  _bindScroll() {
    let ticking = false;
    this.dom.container.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          this._calcVisibleRange();
          this._renderBody();
          ticking = false;
        });
        ticking = true;
      }
    });
  }

  // ========== 列宽拖拽 ==========
  _bindColumnResize() {
    const handles = this.dom.thead.querySelectorAll('.col-resize-handle');
    const thList = this.dom.thead.querySelectorAll('th');

    handles.forEach((handle, index) => {
      handle.addEventListener('mousedown', e => {
        e.stopPropagation();
        const startX = e.clientX;
        const startWidth = parseFloat(thList[index].style.width);

        const onMouseMove = e => {
          const newWidth = Math.max(50, startWidth + e.clientX - startX);
          thList[index].style.width = `${newWidth}px`;
          // table-layout:fixed 自动同步 td 宽度，无需手动修改
        };

        const onMouseUp = () => {
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
      });
    });
  }

  // ========== 排序 ==========
  _handleSort(prop) {
    const { sortProp, sortOrder, data } = this.state;

    let newOrder = sortProp !== prop ? 'asc' :
      sortOrder === 'asc' ? 'desc' :
      sortOrder === 'desc' ? '' : 'asc';

    this.state.sortProp = prop;
    this.state.sortOrder = newOrder;

    if (newOrder) {
      data.sort((a, b) => {
        if (a[prop] < b[prop]) return newOrder === 'asc' ? -1 : 1;
        if (a[prop] > b[prop]) return newOrder === 'asc' ? 1 : -1;
        return 0;
      });
    } else {
      // 恢复原始顺序
      data.sort((a, b) => a.id - b.id);
    }

    this._updateSortArrow();
    this._renderBody();
  }

  _updateSortArrow() {
    this.dom.thead.querySelectorAll('.sort-arrow').forEach(arrow => {
      arrow.className = 'sort-arrow';
      arrow.textContent = '↕';
    });

    if (this.state.sortOrder) {
      const th = this.dom.thead.querySelector(`[data-prop="${this.state.sortProp}"]`);
      const arrow = th?.querySelector('.sort-arrow');
      if (arrow) {
        arrow.classList.add(this.state.sortOrder);
        arrow.textContent = this.state.sortOrder === 'asc' ? '↑' : '↓';
      }
    }
  }

  // ========== 行选择 ==========
  _handleRowSelect(id, checked) {
    checked ? this.state.selectedIds.add(id) : this.state.selectedIds.delete(id);
    this._updateSelectionState();
  }

  _handleSelectAll(checked) {
    checked
      ? this.state.data.forEach(row => this.state.selectedIds.add(row.id))
      : this.state.selectedIds.clear();
    this._updateSelectionState();
    this._renderBody();
  }

  _updateSelectionState() {
    const total = this.state.data.length;
    const selected = this.state.selectedIds.size;

    this.state.isAllSelected = selected === total && total > 0;
    this.state.isIndeterminate = selected > 0 && selected < total;

    const headerCheckbox = this.dom.thead.querySelector('.vt-checkbox');
    if (headerCheckbox) {
      headerCheckbox.checked = this.state.isAllSelected;
      headerCheckbox.indeterminate = this.state.isIndeterminate;
    }

    const selectedRows = this.state.data.filter(row => this.state.selectedIds.has(row.id));
    this.options.onSelectionChange(selectedRows);
  }

  // ========== 单元格编辑 ==========
  _bindCellEdit() {
    // 点击外部关闭编辑
    document.addEventListener('click', e => {
      if (!e.target.classList.contains('vt-cell-editor')) {
        this._finishEdit();
      }
    });
  }

  _startEditCell(td, row, prop) {
    this._finishEdit();
    const value = row[prop] ?? '';
    
    const input = document.createElement('input');
    input.className = 'vt-cell-editor';
    input.value = value;
    
    td.textContent = '';
    td.appendChild(input);
    input.focus();
    input.select();

    this.state.currentEditCell = { td, row, prop, input };

    input.addEventListener('blur', () => this._finishEdit());
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') this._finishEdit();
      if (e.key === 'Escape') {
        this.state.currentEditCell = null;
        td.textContent = value;
      }
    });
  }

  _finishEdit() {
    if (!this.state.currentEditCell) return;
    const { td, row, prop, input } = this.state.currentEditCell;
    
    const newValue = input.value;
    row[prop] = newValue;
    td.textContent = newValue;
    
    this.state.currentEditCell = null;
  }

  // ========== 右键菜单 ==========
  _bindContextMenu() {
    if (!this.options.contextMenu?.length) return;

    let menuEl = null;
    let currentRow = null;

    const closeMenu = () => {
      menuEl?.remove();
      menuEl = null;
      currentRow = null;
    };

    // 行右键
    this.dom.tbody.addEventListener('contextmenu', e => {
      const tr = e.target.closest('tr');
      if (!tr || tr.classList.contains('vt-phantom')) return;

      e.preventDefault();
      const index = parseInt(tr.dataset.index);
      currentRow = this.state.data[index];

      // 创建菜单
      closeMenu();
      menuEl = document.createElement('div');
      menuEl.className = 'vt-context-menu';

      this.options.contextMenu.forEach(item => {
        if (item.divider) {
          const divider = document.createElement('div');
          divider.className = 'menu-divider';
          menuEl.appendChild(divider);
        } else {
          const menuItem = document.createElement('div');
          menuItem.className = 'menu-item';
          menuItem.textContent = item.label;
          menuItem.addEventListener('click', () => {
            item.action?.(currentRow);
            closeMenu();
          });
          menuEl.appendChild(menuItem);
        }
      });

      // 位置计算
      const { clientX, clientY } = e;
      menuEl.style.left = `${clientX}px`;
      menuEl.style.top = `${clientY}px`;

      document.body.appendChild(menuEl);
    });

    // 点击外部关闭
    document.addEventListener('click', closeMenu);
    document.addEventListener('scroll', closeMenu, true);
  }

  // ========== 对外 API ==========
  setData(newData) {
    this.state.data = [...newData];
    this.state.sourceData = [...newData];
    this.dom.container.scrollTop = 0;
    this._calcVisibleRange();
    this._renderBody();
  }

  scrollToRow(index) {
    this.dom.container.scrollTo({
      top: index * this.options.rowHeight,
      behavior: 'smooth'
    });
  }

  getSelectedRows() {
    return this.state.data.filter(row => this.state.selectedIds.has(row.id));
  }

  clearSelection() {
    this.state.selectedIds.clear();
    this._updateSelectionState();
    this._renderBody();
  }

  destroy() {
    this.dom.container.innerHTML = '';
    this.state.selectedIds.clear();
  }
}
