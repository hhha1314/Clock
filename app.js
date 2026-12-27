/* GitHub 手机版 — 纯前端 GitHub 网页客户端
 * 数据直接来自 api.github.com，令牌只保存在本机 localStorage。 */
(function () {
  'use strict';

  var API = 'https://api.github.com';
  var TOKEN_KEY = 'ghm_token';
  var token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { token = ''; }

  var appEl = document.getElementById('app');
  var titleEl = document.getElementById('title');
  var backBtn = document.getElementById('backBtn');
  var settingsBtn = document.getElementById('settingsBtn');
  var toastEl = document.getElementById('toast');
  var toastTimer = null;

  function GhmError(message, kind) {
    var err = new Error(message);
    err.kind = kind || 'error';
    return err;
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
  }

  function enc(value) {
    return encodeURIComponent(String(value));
  }

  function encPath(path) {
    return String(path || '').split('/').filter(Boolean).map(enc).join('/');
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  function setTitle(text, back) {
    titleEl.textContent = text || 'GitHub';
    backBtn.hidden = !back;
  }

  function loadingHTML(text) {
    return '<div class="loading"><span class="spinner"></span>' + esc(text || '加载中…') + '</div>';
  }

  function emptyHTML(text) {
    return '<div class="empty">' + esc(text || '暂无内容') + '</div>';
  }

  function errorHTML(error) {
    var message = error instanceof Error ? error.message : String(error);
    var kind = error && error.kind ? error.kind : 'error';
    var auth = kind === 'auth'
      ? '<div class="small muted" style="margin-top:8px"><a href="#/settings">去设置令牌</a></div>'
      : '';
    return '<div class="card"><div class="error">' + esc(message) + '</div>' + auth +
      '<button id="retryBtn" class="btn small" style="margin-top:10px">重试</button></div>';
  }

  function renderError(error) {
    appEl.innerHTML = errorHTML(error);
    var retry = document.getElementById('retryBtn');
    if (retry !== null) retry.addEventListener('click', route);
  }

  function api(path, options) {
    options = options || {};
    var headers = {
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    if (options.headers) {
      Object.keys(options.headers).forEach(function (k) { headers[k] = options.headers[k]; });
    }
    return fetch(API + path, { method: options.method || 'GET', headers: headers })
      .then(function (res) {
        if (res.status === 204) return null;
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
          if (res.status === 401) throw GhmError('令牌无效或已过期，请到设置里更新 Personal Access Token', 'auth');
          if (res.status === 403) {
            var remaining = res.headers.get('x-ratelimit-remaining');
            var msg = remaining === '0'
              ? 'API 请求次数已用完，请稍后再试，或在设置里填入令牌（5000 次/小时）'
              : ((data && data.message) || '访问被拒绝（403）');
            throw GhmError(msg, 'forbidden');
          }
          if (res.status === 404) throw GhmError('未找到该内容（404）', 'notfound');
          if (!res.ok) throw GhmError((data && data.message) || ('请求失败（' + res.status + '）'), 'error');
          return data;
        });
      })
      .catch(function (err) {
        if (err && err.kind) throw err;
        throw GhmError('网络错误，请检查网络后重试', 'network');
      });
  }

  function b64decode(value) {
    var clean = String(value).replace(/\s+/g, '');
    var binary = atob(clean);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function rawText(owner, repo, branch, path) {
    var url = 'https://raw.githubusercontent.com/' + enc(owner) + '/' + enc(repo) + '/' +
      (branch ? enc(branch) : 'HEAD') + '/' + encPath(path);
    return fetch(url, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw GhmError('无法读取文件内容（' + res.status + '）');
      return res.text();
    });
  }

  function formatSize(n) {
    if (n === null || n === undefined) return '';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }

  function timeAgo(iso) {
    var t = new Date(iso).getTime();
    if (!t) return '';
    var s = Math.floor((Date.now() - t) / 1000);
    if (s < 60) return '刚刚';
    if (s < 3600) return Math.floor(s / 60) + ' 分钟前';
    if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    if (s < 86400 * 30) return Math.floor(s / 86400) + ' 天前';
    try { return new Date(iso).toLocaleDateString(); } catch (e) { return ''; }
  }

  /* ---- 迷你 Markdown 渲染 ---- */
  function safeUrl(url) {
    return /^(https?:|#|\/)/i.test(url || '') ? url : '#';
  }
  function inlineMd(s) {
    s = s.replace(/`([^`]+)`/g, function (m, c) { return '<code>' + c + '</code>'; });
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (m, alt, src) {
      return '<img alt="' + alt + '" src="' + safeUrl(src) + '" loading="lazy">';
    });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, text, href) {
      return '<a href="' + safeUrl(href) + '" rel="noopener noreferrer">' + text + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return s;
  }
  function renderMarkdown(src) {
    var lines = esc(src || '').split('\n');
    var out = [], inCode = false, codeBuf = [], listBuf = [], para = [];
    function flushPara() {
      if (para.length) { out.push('<p>' + inlineMd(para.join(' ')) + '</p>'); para = []; }
    }
    function flushList() {
      if (listBuf.length) {
        out.push('<ul>' + listBuf.map(function (li) { return '<li>' + inlineMd(li) + '</li>'; }).join('') + '</ul>');
        listBuf = [];
      }
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.slice(0, 3) === '```') {
        flushPara(); flushList();
        if (inCode) { out.push('<pre><code>' + codeBuf.join('\n') + '</code></pre>'); codeBuf = []; inCode = false; }
        else inCode = true;
        continue;
      }
      if (inCode) { codeBuf.push(line); continue; }
      if (/^\s*$/.test(line)) { flushPara(); flushList(); continue; }
      var h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        flushPara(); flushList();
        var lvl = h[1].length + 1;
        out.push('<h' + lvl + '>' + inlineMd(h[2]) + '</h' + lvl + '>');
        continue;
      }
      if (/^>\s?/.test(line)) {
        flushPara(); flushList();
        out.push('<blockquote>' + inlineMd(line.replace(/^>\s?/, '')) + '</blockquote>');
        continue;
      }
      var li = line.match(/^[-*+]\s+(.*)$/);
      if (li) { flushPara(); listBuf.push(li[1]); continue; }
      li = line.match(/^\d+\.\s+(.*)$/);
      if (li) { flushPara(); listBuf.push(li[1]); continue; }
      if (/^(-{3,}|\*{3,})$/.test(line)) { flushPara(); flushList(); out.push('<hr>'); continue; }
      para.push(line);
    }
    flushList(); flushPara();
    if (inCode) out.push('<pre><code>' + codeBuf.join('\n') + '</code></pre>');
    return out.join('');
  }

  /* ---- 各页面 ---- */
  function renderHome() {
    setTitle('GitHub', false);
    appEl.innerHTML =
      '<div class="card">' +
        '<h2 class="title-lg">仓库</h2>' +
        '<p class="muted small">输入 GitHub 用户名查看公开仓库；填令牌后可查看自己的私有仓库。</p>' +
        '<div class="row" style="margin-top:10px">' +
          '<input id="userInput" placeholder="用户名，如 torvalds" style="flex:1">' +
          '<button id="goBtn" class="btn primary">打开</button>' +
        '</div>' +
        '<button id="myBtn" class="btn block" style="margin-top:10px"' + (token ? '' : ' disabled') + '>我的仓库</button>' +
        (!token ? '<p class="small muted" style="margin-top:8px">未设置令牌：仅能看公开仓库，API 每小时 60 次。<a href="#/settings">去设置</a></p>' : '') +
      '</div>' +
      '<div id="repoList"></div>';

    var goBtn = document.getElementById('goBtn');
    var input = document.getElementById('userInput');
    var myBtn = document.getElementById('myBtn');
    function openUser(name) {
      name = (name || '').trim();
      if (!name) { showToast('请输入用户名'); return; }
      location.hash = '#/user/' + enc(name);
    }
    goBtn.addEventListener('click', function () { openUser(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') openUser(input.value); });
    if (myBtn) {
      myBtn.addEventListener('click', function () {
        if (token) location.hash = '#/user/__me__';
      });
    }
  }

  function renderSettings() {
    setTitle('设置', true);
    appEl.innerHTML =
      '<div class="card">' +
        '<h3 style="margin-top:0">Personal Access Token</h3>' +
        '<p class="muted small">令牌只保存在本机浏览器的 localStorage，只会发送给 api.github.com，不会经过任何第三方服务器。建议创建「细粒度令牌」，只勾选需要读取的仓库，权限设为只读。</p>' +
        '<input id="tokenInput" type="password" placeholder="github_pat_… 或 ghp_…" value="' + esc(token) + '">' +
        '<div class="row" style="margin-top:10px">' +
          '<button id="saveToken" class="btn primary" style="flex:1">保存</button>' +
          '<button id="clearToken" class="btn">清除</button>' +
        '</div>' +
        '<p class="small muted" style="margin-top:10px">创建令牌：github.com → 头像 → Settings → Developer settings → Personal access tokens → Fine-grained tokens。</p>' +
      '</div>' +
      '<div class="card">' +
        '<h3 style="margin-top:0">关于</h3>' +
        '<p class="small muted">纯前端网页应用，数据直接来自 GitHub 公开 API。在浏览器菜单里选「添加到主屏幕」即可像 APP 一样使用；支持离线打开应用外壳。</p>' +
      '</div>';

    var saveBtn = document.getElementById('saveToken');
    var clearBtn = document.getElementById('clearToken');
    var tokenInput = document.getElementById('tokenInput');
    saveBtn.addEventListener('click', function () {
      token = (tokenInput.value || '').trim();
      try {
        if (token) localStorage.setItem(TOKEN_KEY, token);
        else localStorage.removeItem(TOKEN_KEY);
        showToast('已保存');
      } catch (e) { showToast('保存失败'); }
    });
    clearBtn.addEventListener('click', function () {
      token = '';
      tokenInput.value = '';
      try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
      showToast('已清除');
    });
  }

  function repoItemHTML(r) {
    return '<div class="item" data-href="#/repo/' + enc(r.owner.login) + '/' + enc(r.name) + '">' +
      '<div class="repo-icon">' + esc((r.name || '?').charAt(0).toUpperCase()) + '</div>' +
      '<div class="body">' +
        '<div class="name">' + esc(r.full_name || r.name) + '</div>' +
        '<div class="desc">' + esc(r.description || '') + '</div>' +
        '<div class="small muted" style="margin-top:4px">★ ' + r.stargazers_count +
          ' · ' + esc(r.language || '—') +
          (r.fork ? ' · Fork' : '') + '</div>' +
      '</div>' +
      (r.private ? '<span class="tag">私有</span>' : '') +
      '<span class="muted" style="font-size:18px">›</span>' +
    '</div>';
  }

  function renderRepos(username) {
    setTitle(username === '__me__' ? '我的仓库' : username, true);
    appEl.innerHTML = loadingHTML('正在加载仓库…');
    var isMe = username === '__me__';
    var request = isMe
      ? api('/user').then(function (me) {
          setTitle(me.login, true);
          return api('/user/repos?per_page=100&sort=updated');
        })
      : api('/users/' + enc(username) + '/repos?per_page=100&sort=updated');
    request.then(function (repos) {
      if (!Array.isArray(repos)) throw GhmError('返回数据异常');
      if (repos.length === 0) { appEl.innerHTML = emptyHTML('该用户没有公开仓库'); return; }
      appEl.innerHTML = repos.map(repoItemHTML).join('');
    }).catch(renderError);
  }

  function breadcrumbHTML(owner, repo, path) {
    var parts = path ? path.split('/') : [];
    var html = '<div class="pathbar"><a class="crumb" href="#/repo/' + enc(owner) + '/' + enc(repo) + '/tree/">' + esc(repo) + '</a>';
    var acc = '';
    parts.forEach(function (p, i) {
      acc = acc ? acc + '/' + p : p;
      var last = i === parts.length - 1;
      html += '<span class="crumb">/</span>';
      if (last) html += '<span class="crumb last">' + esc(p) + '</span>';
      else html += '<a class="crumb" href="#/repo/' + enc(owner) + '/' + enc(repo) + '/tree/' + encPath(acc) + '">' + esc(p) + '</a>';
    });
    return html + '</div>';
  }

  function repoShellHTML(meta, active) {
    var tabs =
      '<div class="tabs">' +
        '<a class="tab' + (active === 'files' ? ' active' : '') + '" href="#/repo/' + enc(meta.owner.login) + '/' + enc(meta.name) + '/tree/">文件</a>' +
        '<a class="tab' + (active === 'issues' ? ' active' : '') + '" href="#/repo/' + enc(meta.owner.login) + '/' + enc(meta.name) + '/issues">Issues</a>' +
      '</div>';
    return '<div class="card">' +
      '<div class="row">' +
        '<div class="repo-icon">' + esc((meta.name || '?').charAt(0).toUpperCase()) + '</div>' +
        '<div class="body">' +
          '<div class="name" style="font-size:16px">' + esc(meta.full_name) + '</div>' +
          '<div class="desc">' + esc(meta.description || '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="row small muted" style="margin-top:10px;gap:14px;flex-wrap:wrap">' +
        '<span>★ ' + meta.stargazers_count + '</span>' +
        '<span>⑂ ' + meta.forks_count + '</span>' +
        '<span>' + esc(meta.language || '—') + '</span>' +
        (meta.license && meta.license.spdx_id ? '<span>' + esc(meta.license.spdx_id) + '</span>' : '') +
        (meta.private ? '<span class="tag">私有</span>' : '') +
      '</div>' +
    '</div>' + tabs + '<div id="repoBody"></div>';
  }

  function renderTree(owner, repo, path) {
    setTitle(owner + '/' + repo, true);
    appEl.innerHTML = loadingHTML('加载仓库…');
    api('/repos/' + enc(owner) + '/' + enc(repo)).then(function (meta) {
      appEl.innerHTML = repoShellHTML(meta, 'files');
      var body = document.getElementById('repoBody');
      body.innerHTML = loadingHTML('加载文件…');
      var target = '/repos/' + enc(owner) + '/' + enc(repo) + '/contents/' + encPath(path);
      if (path) target += '?ref=' + enc(meta.default_branch);
      return api(target).then(function (data) {
        if (Array.isArray(data)) {
          data = data.slice().sort(function (a, b) {
            if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
            return (a.name || '').localeCompare(b.name || '');
          });
          body.innerHTML = breadcrumbHTML(owner, repo, path) +
            (data.length
              ? data.map(function (entry) {
                  var child = path ? path + '/' + entry.name : entry.name;
                  var isDir = entry.type === 'dir';
                  var href = isDir
                    ? '#/repo/' + enc(owner) + '/' + enc(repo) + '/tree/' + encPath(child)
                    : '#/repo/' + enc(owner) + '/' + enc(repo) + '/blob/' + encPath(child);
                  return '<div class="item" data-href="' + href + '">' +
                    '<div class="ico">' + (isDir ? '📁' : '📄') + '</div>' +
                    '<div class="body"><div class="name">' + esc(entry.name) + '</div></div>' +
                    '<span class="small muted">' + (isDir ? '' : formatSize(entry.size)) + '</span>' +
                  '</div>';
                }).join('')
              : emptyHTML('该目录为空'));
        } else {
          // 路径指向单个文件，直接跳到文件视图
          location.hash = '#/repo/' + enc(owner) + '/' + enc(repo) + '/blob/' + encPath(path);
        }
      }).catch(function (e) { body.innerHTML = errorHTML(e); });
    }).catch(renderError);
  }

  function renderFile(owner, repo, path) {
    var name = path.split('/').pop() || path;
    setTitle(name, true);
    appEl.innerHTML =
      '<div class="card small muted" style="margin-bottom:8px">' + esc(path) + '</div>' +
      '<div id="fileBody">' + loadingHTML('读取文件…') + '</div>';
    var body = document.getElementById('fileBody');
    api('/repos/' + enc(owner) + '/' + enc(repo)).then(function (meta) {
      return api('/repos/' + enc(owner) + '/' + enc(repo) + '/contents/' + encPath(path) + '?ref=' + enc(meta.default_branch))
        .then(function (data) {
          if (data && data.encoding === 'base64' && data.content && data.size < 900000) {
            var text = b64decode(data.content);
            return { text: text, binary: text.indexOf('\u0000') >= 0 };
          }
          return rawText(owner, repo, meta.default_branch, path).then(function (text) {
            return { text: text, binary: text.indexOf('\u0000') >= 0 };
          });
        })
        .catch(function () {
          return rawText(owner, repo, meta.default_branch, path).then(function (text) {
            return { text: text, binary: text.indexOf('\u0000') >= 0 };
          });
        })
        .then(function (result) {
          if (result.binary) { body.innerHTML = emptyHTML('二进制文件，无法预览'); return; }
          var isMd = /\.(md|markdown|mdown)$/i.test(name);
          body.innerHTML = isMd
            ? '<div class="card md">' + renderMarkdown(result.text) + '</div>'
            : '<div class="code-wrap"><pre class="code">' + esc(result.text) + '</pre></div>';
        });
    }).catch(function (e) { body.innerHTML = errorHTML(e); });
  }

  function issueItemHTML(owner, repo, issue) {
    var labels = (issue.labels || []).map(function (l) {
      return '<span class="label" style="background:#' + (l.color || '30363d') + '">' + esc(l.name) + '</span>';
    }).join(' ');
    return '<div class="item" data-href="#/repo/' + enc(owner) + '/' + enc(repo) + '/issues/' + issue.number + '">' +
      '<div class="body">' +
        '<div class="name">' + esc(issue.title) + ' <span class="muted small">#' + issue.number + '</span></div>' +
        (labels ? '<div class="desc" style="margin-top:3px">' + labels + '</div>' : '') +
        '<div class="small muted" style="margin-top:4px">' + issue.comments + ' 条评论 · ' +
          esc(issue.user && issue.user.login) + ' · ' + timeAgo(issue.created_at) + '</div>' +
      '</div>' +
      '<span class="issue-state ' + issue.state + '">' + (issue.state === 'open' ? 'Open' : 'Closed') + '</span>' +
    '</div>';
  }

  function renderIssues(owner, repo) {
    setTitle(owner + '/' + repo, true);
    appEl.innerHTML = loadingHTML('加载仓库…');
    api('/repos/' + enc(owner) + '/' + enc(repo)).then(function (meta) {
      appEl.innerHTML = repoShellHTML(meta, 'issues');
      var body = document.getElementById('repoBody');
      body.innerHTML = loadingHTML('加载 Issues…');
      return api('/repos/' + enc(owner) + '/' + enc(repo) + '/issues?state=open&per_page=50').then(function (issues) {
        if (!Array.isArray(issues)) throw GhmError('返回数据异常');
        body.innerHTML = issues.length
          ? issues.map(function (i) { return issueItemHTML(owner, repo, i); }).join('')
          : emptyHTML('暂无开放的 Issue');
      }).catch(function (e) { body.innerHTML = errorHTML(e); });
    }).catch(renderError);
  }

  function commentHTML(c) {
    return '<div class="card">' +
      '<div class="row">' +
        '<img src="' + esc(c.user && c.user.avatar_url) + '" width="24" height="24" style="border-radius:50%" alt="" loading="lazy">' +
        '<span class="small">' + esc(c.user && c.user.login) + '</span>' +
        '<span class="muted small">' + timeAgo(c.created_at) + '</span>' +
      '</div>' +
      '<div class="md" style="margin-top:8px">' + renderMarkdown(c.body || '') + '</div>' +
    '</div>';
  }

  function renderIssue(owner, repo, number) {
    setTitle('#' + number, true);
    appEl.innerHTML = loadingHTML('加载 Issue…');
    Promise.all([
      api('/repos/' + enc(owner) + '/' + enc(repo) + '/issues/' + number),
      api('/repos/' + enc(owner) + '/' + enc(repo) + '/issues/' + number + '/comments')
    ]).then(function (results) {
      var issue = results[0];
      var comments = results[1] || [];
      var labels = (issue.labels || []).map(function (l) {
        return '<span class="label" style="background:#' + (l.color || '30363d') + '">' + esc(l.name) + '</span>';
      }).join(' ');
      appEl.innerHTML =
        '<div class="card">' +
          '<div class="name" style="font-size:17px">' + esc(issue.title) + ' <span class="muted small">#' + issue.number + '</span></div>' +
          '<div class="row small muted" style="margin-top:8px;flex-wrap:wrap">' +
            '<span class="issue-state ' + issue.state + '">' + (issue.state === 'open' ? 'Open' : 'Closed') + '</span>' +
            '<span>' + esc(issue.user && issue.user.login) + '</span>' +
            '<span>' + timeAgo(issue.created_at) + '</span>' +
            '<span>' + issue.comments + ' 条评论</span>' +
          '</div>' +
          (labels ? '<div class="row" style="margin-top:8px;flex-wrap:wrap">' + labels + '</div>' : '') +
          '<div class="md" style="margin-top:12px">' + renderMarkdown(issue.body || '') + '</div>' +
        '</div>' +
        '<h3 class="muted" style="font-size:14px">评论</h3>' +
        (comments.length ? comments.map(commentHTML).join('') : '<div class="empty">暂无评论</div>');
    }).catch(renderError);
  }

  /* ---- 路由 ---- */
  function route() {
    var hash = location.hash.replace(/^#\/?/, '');
    var parts = hash.split('/').filter(Boolean);
    if (parts.length === 0) return renderHome();
    if (parts[0] === 'settings') return renderSettings();
    if (parts[0] === 'user') {
      if (!parts[1]) return renderHome();
      return renderRepos(parts[1]);
    }
    if (parts[0] === 'repo') {
      var owner = parts[1], repo = parts[2];
      if (!owner || !repo) return renderHome();
      var rest = parts.slice(3);
      if (rest[0] === 'tree') {
        var treePath = rest.slice(1).map(decodeURIComponent).join('/');
        return renderTree(owner, repo, treePath);
      }
      if (rest[0] === 'blob') {
        var blobPath = rest.slice(1).map(decodeURIComponent).join('/');
        return renderFile(owner, repo, blobPath);
      }
      if (rest[0] === 'issues') {
        if (rest[1]) return renderIssue(owner, repo, rest[1]);
        return renderIssues(owner, repo);
      }
      location.hash = '#/repo/' + enc(owner) + '/' + enc(repo) + '/tree/';
      return;
    }
    return renderHome();
  }

  /* ---- 事件 ---- */
  backBtn.addEventListener('click', function () { history.back(); });
  settingsBtn.addEventListener('click', function () { location.hash = '#/settings'; });
  appEl.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('[data-href]') : null;
    if (link) {
      event.preventDefault();
      location.hash = link.getAttribute('data-href');
    }
  });
  window.addEventListener('hashchange', route);

  /* ---- PWA ---- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  route();
})();
