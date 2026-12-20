/* DeepVerify evidence comparison v2. Shared by the browser and Node tests. */
(function (root, factory) {
    const engine = factory();
    if (typeof module === 'object' && module.exports) module.exports = engine;
    else root.DeepVerifyEngine = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    const VERSION = '2.0.0';
    const RULES = Object.freeze({ provenance: 0.55, agreement: 0.20, coverage: 0.25,
        alignment: 0.55, polarityAlignment: 0.65, numericTolerance: 1e-6 });
    const SOURCE_CAP = 4;
    const MAX_CLAIM_SENTENCES = 40;
    const STOPWORDS = new Set('a an the and or of in on at by for to from with is are was were be been being this that these those it its i you he she we they them my your his her our their as also'.split(' '));
    const NEGATION = /\b(?:not|never|no|cannot|denied|denies|false)\b|没有|并未|并非|否认|未曾|不能|不是|不属实|未|不|无/giu;
    const OFFICIAL_DOMAINS = ['gov.cn', 'cdc.gov', 'who.int', 'xinhuanet.com', 'people.com.cn', 'cctv.com', 'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk'];
    const ACADEMIC_DOMAINS = ['nature.com', 'science.org', 'arxiv.org', 'ieee.org', 'acm.org'];
    const CHANNELS = new Set(['bocha', 'tavily', 'searxng', 'brave', 'exa', 'serper', 'serpapi', 'wikipedia', 'crawler', 'web']);
    const TRACKING_PARAM = /^utm_/i, TRACKING_EXACT = /^(fbclid|gclid|msclkid)$/i;
    const NUMBER_IN_CLAIM = /[-+]?\d+(?:[.,]\d+)*/g;
    const clamp = (x, lo = 0, hi = 1) => Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo;
    const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
    const round = x => Math.round(clamp(x) * 10000) / 10000;
    const cleanText = value => String(value ?? '').normalize('NFKC').replace(/[“”‘’]/g, "'").replace(/\s+/g, ' ').trim();

    // Bounded memoisation of pure text helpers; public outputs are unchanged.
    function memoized(compute) {
        const cache = new Map();
        return value => { const key = String(value ?? ''); if (key.length > 1024) return compute(key); const hit = cache.get(key); if (hit !== undefined) return hit; const result = compute(key); if (cache.size >= 512) cache.clear(); cache.set(key, result); return result; };
    }

    function tokenize(value) {
        const chunks = cleanText(value).toLowerCase().match(/[a-z]+(?:'[a-z]+)?|\d+(?:\.\d+)?|[\u3400-\u9fff]+/g) || [];
        const tokens = [];
        for (const chunk of chunks) {
            if (/^[\u3400-\u9fff]+$/.test(chunk)) {
                const chars = Array.from(chunk);
                if (chars.length === 1) tokens.push('zh:' + chunk);
                else for (let i = 0; i < chars.length - 1; i++) tokens.push('zh:' + chars[i] + chars[i + 1]);
            } else if (!STOPWORDS.has(chunk)) tokens.push(chunk);
        }
        return tokens;
    }
    const tokenizeCached = memoized(tokenize), cleanCached = memoized(cleanText);
    const countsCached = memoized(text => { const counts = new Map(); for (const token of tokenize(text)) counts.set(token, (counts.get(token) || 0) + 1); return counts; });
    const stripCached = memoized(stripPolarity), numbersCached = memoized(extractNumbers);

    function sentenceSplit(text) {
        return String(text ?? '').replace(/(\d)\.(\d)/g, '$1\uE000$2')
            .split(/[。！？.!?;；\n]+/).map(s => cleanText(s.replace(/\uE000/g, '.')))
            .filter(s => s.length >= 6).map(s => s.slice(0, 600));
    }
    function buildVocab(docs) {
        const vocab = new Map();
        for (const doc of docs || []) for (const t of tokenize(typeof doc === 'string' ? doc : doc?.text)) if (!vocab.has(t)) vocab.set(t, vocab.size);
        return vocab;
    }
    function bagOfWords(text, vocab) {
        const vector = Array(vocab.size).fill(0);
        for (const t of tokenize(text)) if (vocab.has(t)) vector[vocab.get(t)]++;
        const norm = Math.sqrt(vector.reduce((total, v) => total + v * v, 0));
        return norm ? vector.map(v => v / norm) : vector;
    }
    function cosine(a, b) {
        if (a.length !== b.length) throw new RangeError('Vector dimensions must match');
        let dot = 0, na = 0, nb = 0;
        for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
        return na && nb ? clamp(dot / Math.sqrt(na * nb), -1, 1) : 0;
    }
    function jaccard(a, b) {
        const x = new Set(a), y = new Set(b), shared = [...x].filter(t => y.has(t)).length;
        return x.size + y.size - shared ? shared / (x.size + y.size - shared) : 0;
    }
    function levenshtein(a, b) {
        let x = Array.from(cleanText(a).toLowerCase()), y = Array.from(cleanText(b).toLowerCase());
        if (x.length < y.length) [x, y] = [y, x];
        let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
        for (let i = 1; i <= x.length; i++) {
            const row = [i];
            for (let j = 1; j <= y.length; j++) row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(x[i - 1] !== y[j - 1]));
            prev = row;
        }
        return prev[y.length];
    }
    function paraphraseScore(a, b) {
        // Character/word overlap; this is not a learned paraphrase model.
        const x = cleanText(a).slice(0, 600), y = cleanText(b).slice(0, 600);
        return .5 * (1 - levenshtein(x, y) / Math.max(Array.from(x).length, Array.from(y).length, 1)) + .5 * jaccard(tokenize(x), tokenize(y));
    }
    function computeTFIDF(documents) {
        const docs = (documents || []).map(value => cleanCached(value)), vocabulary = new Map(), counts = [], df = new Map();
        for (const doc of docs) {
            const tf = countsCached(doc); counts.push(tf);
            for (const token of tf.keys()) { if (!vocabulary.has(token)) vocabulary.set(token, vocabulary.size); df.set(token, (df.get(token) || 0) + 1); }
        }
        const vectors = docs.map((document, i) => {
            const tf = counts[i], vector = Array(vocabulary.size).fill(0);
            let total = 0; for (const n of tf.values()) total += n;
            for (const [token, n] of tf) vector[vocabulary.get(token)] = (n / (total || 1)) * (Math.log((docs.length + 1) / (df.get(token) + 1)) + 1);
            let sumSquares = 0; for (const value of vector) sumSquares += value * value;
            const magnitude = Math.sqrt(sumSquares), normalizedVector = magnitude ? vector.map(v => v / magnitude) : vector.slice();
            const keywords = [...tf].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([t]) => t.replace(/^zh:/, ''));
            return { document, vector, normalizedVector, magnitude, keywords };
        });
        return { vectors, vocabulary: [...vocabulary.keys()], documentFrequency: Object.fromEntries(df) };
    }
    function projectTo3D(tfidfData) {
        // PCA through the N×N Gram matrix, avoiding a V×V feature covariance matrix.
        const items = tfidfData?.vectors || [], n = items.length;
        if (!n) return [];
        if (!items[0]?.vector) throw new RangeError('TF-IDF vectors are required');
        const v = items[0].vector.length;
        if (items.some(item => !item.vector || item.vector.length !== v)) throw new RangeError('TF-IDF vectors must share a vocabulary');
        const means = Array(v).fill(0);
        items.forEach(item => item.vector.forEach((x, i) => { means[i] += x / n; }));
        const z = items.map(item => item.vector.map((x, i) => x - means[i]));
        const gram = Array.from({length:n}, () => Array(n).fill(0));
        for (let i=0;i<n;i++) for (let j=i;j<n;j++) {
            let dot=0;for (let k=0;k<v;k++) dot+=z[i][k]*z[j][k];
            gram[i][j]=gram[j][i]=dot;
        }
        const u=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>Number(i===j)));
        for(let sweep=0;sweep<30;sweep++) {
            let max=0;
            for(let p=0;p<n;p++) for(let q=p+1;q<n;q++) {
                const off=gram[p][q];max=Math.max(max,Math.abs(off));
                if(Math.abs(off)<1e-12) continue;
                const theta=.5*Math.atan2(2*off,gram[q][q]-gram[p][p]),c=Math.cos(theta),sn=Math.sin(theta);
                const pp=gram[p][p],qq=gram[q][q];
                for(let k=0;k<n;k++) if(k!==p && k!==q) {
                    const kp=gram[k][p],kq=gram[k][q];
                    gram[k][p]=gram[p][k]=c*kp-sn*kq;
                    gram[k][q]=gram[q][k]=sn*kp+c*kq;
                }
                gram[p][p]=c*c*pp-2*c*sn*off+sn*sn*qq;
                gram[q][q]=sn*sn*pp+2*c*sn*off+c*c*qq;gram[p][q]=gram[q][p]=0;
                for(let k=0;k<n;k++) {const a=u[k][p],b=u[k][q];u[k][p]=c*a-sn*b;u[k][q]=sn*a+c*b;}
            }
            if(max<1e-10) break;
        }
        const axes=Array.from({length:n},(_,i)=>({index:i,value:Math.max(0,gram[i][i])})).filter(x=>x.value>1e-10).sort((a,b)=>b.value-a.value || a.index-b.index).slice(0,3);
        for(const axis of axes) {
            let pivot=0;for(let i=1;i<n;i++) if(Math.abs(u[i][axis.index])>Math.abs(u[pivot][axis.index])) pivot=i;
            axis.sign=u[pivot][axis.index]<0?-1:1;
        }
        const positions=items.map((_,i)=>[0,1,2].map(k=>axes[k]?u[i][axes[k].index]*Math.sqrt(axes[k].value)*axes[k].sign:0));
        let scale=0;positions.forEach(p=>p.forEach(x=>{scale=Math.max(scale,Math.abs(x));}));
        return items.map((item,i)=>({...item,position3D:positions[i],normalizedPosition:positions[i].map(x=>scale?x/scale*12:0),pcaDimensions:axes.length,isProjectionEmpty:!axes.length}));
    }
    function canonicalizeUrl(raw) {
        try {
            const url = new URL(String(raw));
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
            url.hash = '';
            for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAM.test(key) || TRACKING_EXACT.test(key)) url.searchParams.delete(key);
            url.searchParams.sort();
            if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
            return url.toString();
        } catch (_) { return ''; }
    }
    function hostname(url) { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch (_) { return ''; } }
    function matchesDomain(host, domain) { return host === domain || host.endsWith('.' + domain); }
    function parseDate(raw) {
        if (!raw) return null;
        // Ambiguous slash dates and partial dates are deliberately not inferred.
        const value = String(raw).trim();
        if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}))?$/.test(value)) return null;
        const datePart = value.slice(0, 10), ms = Date.parse(value.length === 10 ? value + 'T00:00:00Z' : value);
        if (!Number.isFinite(ms)) return null;
        // Reject impossible dates normalized by Date.parse (e.g. February 30).
        const midnight = new Date(datePart + 'T00:00:00Z');
        if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== datePart) return null;
        return new Date(ms).toISOString();
    }
    function normalizeSource(source = {}) {
        if (source === null || typeof source !== 'object') source = {};
        const originalUrl = canonicalizeUrl(source.url || source.link), candidate = canonicalizeUrl(source.canonicalUrl || source.canonical_url);
        const url = candidate && hostname(candidate) === hostname(originalUrl) ? candidate : originalUrl;
        const host = hostname(url), channel = cleanText(source.searchEngine || source.engine || (CHANNELS.has(String(source.source).toLowerCase()) ? source.source : '')).toLowerCase();
        const publisher = cleanText(source.publisher || (!CHANNELS.has(String(source.source).toLowerCase()) ? source.source : '') || host || '未知来源');
        const publishedAt = parseDate(source.publishedAt || source.datePublished || source.published_date || (source.dateKind === 'retrieval' ? '' : source.date));
        return { id: cleanText(source.id) || url || publisher, title: cleanText(source.title || source.name).slice(0, 1000), url, canonicalUrl: url,
            originalUrl, snippet: cleanText(source.snippet || source.content || source.body_text).slice(0, 10000),
            publisher, publisherHost: host, source: publisher, searchEngine: channel, engine: channel,
            searchEngines: [...new Set([...(Array.isArray(source.searchEngines) ? source.searchEngines : []), channel].filter(Boolean))].sort(),
            publishedAt, date: publishedAt || '', retrievedAt: parseDate(source.retrievedAt || source.crawl_time),
            publicationDateConflict: !!source.publicationDateConflict,
            rawPublishedAt: cleanText(source.rawPublishedAt || source.publishedAt || source.datePublished || source.published_date || (source.dateKind === 'retrieval' ? '' : source.date)) };
    }
    function normalizeSources(inputs) {
        const byUrl = new Map(), unique = [], duplicates = [];
        for (const input of inputs || []) {
            const s = normalizeSource(input);
            const key = s.url || JSON.stringify([s.publisher, s.title, s.snippet]);
            if (byUrl.has(key)) {
                const kept = byUrl.get(key);
                duplicates.push({ url: s.url, keptId: kept.id, duplicateId: s.id });
                kept.searchEngines = [...new Set([...kept.searchEngines, ...s.searchEngines])].sort();
                if (s.snippet.length > kept.snippet.length) kept.snippet = s.snippet;
                if (!kept.title) kept.title = s.title;
                if (!kept.publishedAt && s.publishedAt) { kept.publishedAt = s.publishedAt; kept.date = s.date; kept.rawPublishedAt = s.rawPublishedAt; }
                else if (kept.publishedAt && s.publishedAt && kept.publishedAt !== s.publishedAt) kept.publicationDateConflict = true;
            } else { byUrl.set(key, s); unique.push(s); }
        }
        return { sources: unique, duplicates };
    }
    function sourceCredibility(source) {
        const s = normalizeSource(source), host = s.publisherHost;
        // Domain provenance prior only. No account-verification or history claim.
        let platform = host ? .4 : 0;
        if (OFFICIAL_DOMAINS.some(d => matchesDomain(host, d))) platform = .85;
        else if (ACADEMIC_DOMAINS.some(d => matchesDomain(host, d))) platform = .7;
        const integrity = (Number(!!s.title) + Number(!!s.url) + Number(!!s.publisherHost) + Number(!!s.snippet) + Number(!!s.publishedAt)) / 5;
        return { name: s.publisher, platform, integrity, credit: 0, overall: platform, host, basis: 'hostname prior; identity and factual accuracy unverified' };
    }
    function scoreSourceCredibility(sources) { return mean((sources || []).map(s => sourceCredibility(s).overall)); }
    function temporalDetails(sources, now = new Date()) {
        const normalized = (sources || []).map(normalizeSource), dates = normalized.map(s => s.publishedAt).filter(Boolean).map(Date.parse);
        const reference = new Date(now).getTime();
        if (!Number.isFinite(reference)) throw new TypeError('Invalid evaluation time');
        const future = normalized.map((s, i) => s.publishedAt && Date.parse(s.publishedAt) > reference ? i : -1).filter(i => i >= 0);
        const fraction = normalized.length ? dates.length / normalized.length : 0;
        let earliest = Infinity, latest = -Infinity;
        for (const ms of dates) { if (ms < earliest) earliest = ms; if (ms > latest) latest = ms; }
        const gapHours = dates.length >= 2 ? (latest - earliest) / 3600000 : null;
        // Long publication intervals need context; they do not prove falsehood.
        return { score: future.length ? 0 : fraction, validDateCount: dates.length, missingDateCount: normalized.length - dates.length, futureSourceIndices: future, gapHours };
    }
    function scoreTemporalConsistency(sources, now) { return temporalDetails(sources || [], now).score; }
    function scoreDataIntegrity(sources) { return mean((sources || []).map(s => sourceCredibility(s).integrity)); }
    function stripPolarity(text) {
        return cleanText(text).toLowerCase().replace(/\bnot only\b/g, '').replace(/不仅|不但/g, '').replace(NEGATION, ' ').replace(/\b(?:refuted|debunked|rejected|confirmed)\b/g, ' ').replace(/证实|辟谣|反驳/g, ' ');
    }
    function polarity(text) {
        const value = cleanText(text).toLowerCase().replace(/\bnot only\b/g, '').replace(/不仅|不但/g, '');
        const matches = value.match(NEGATION) || [];
        return matches.length % 2 ? 'negative' : 'positive';
    }
    function extractNumbers(text) {
        const input = cleanText(text).replace(/百分之(\d+(?:\.\d+)?)/g, '$1%').replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ').replace(/https?:\/\/\S+/g, ' ');
        const regex = /([-+]?\d+(?:,\d{3})*(?:\.\d+)?)\s*(万亿|亿|万|千|百)?\s*(美元|人民币|元|公里|千米|km|公斤|kg|吨|人|次|年|%)?/giu;
        const result = [];
        let m;
        while ((m = regex.exec(input))) {
            const scale = ({'万亿':1e12, '亿':1e8, '万':1e4, '千':1e3, '百':1e2})[m[2]] || 1;
            const suffix = (m[3] || '').toLowerCase();
            const unit = ['元','人民币'].includes(suffix) ? 'CNY' : suffix === '美元' ? 'USD' : suffix === '%' ? '%' : ['公里', '千米', 'km'].includes(suffix) ? 'km' : ['公斤', 'kg', '吨'].includes(suffix) ? 'kg' : suffix || 'number';
            const value = Number(m[1].replace(/,/g, '')) * scale * (suffix === '吨' ? 1000 : 1);
            const context = cleanText(input.slice(Math.max(0, m.index - 16), m.index) + input.slice(regex.lastIndex, regex.lastIndex + 12)).replace(/[-+]?\d+(?:\.\d+)?/g, '').replace(/\s+/g, ' ');
            if (Number.isFinite(value)) result.push({ value, unit, raw: m[0], context });
        }
        return result;
    }
    function textSimilarity(a, b) {
        const tfidf = computeTFIDF([a, b]);
        return cosine(tfidf.vectors[0].normalizedVector, tfidf.vectors[1].normalizedVector);
    }
    function numericDifferences(a, b) {
        const x = numbersCached(a), y = numbersCached(b), differences = [], used = new Set();
        for (const p of x) {
            const candidates = y.map((q, i) => ({ q, i, sim: textSimilarity(p.context, q.context) }))
                .filter(c => !used.has(c.i) && c.q.unit === p.unit && c.sim >= .65).sort((a, b) => b.sim - a.sim || a.i - b.i);
            const best = candidates[0];
            if (!best) continue;
            used.add(best.i);
            if (Math.abs(p.value - best.q.value) > RULES.numericTolerance * Math.max(Math.abs(p.value), Math.abs(best.q.value), 1)) differences.push({ left: p.raw, right: best.q.raw, unit: p.unit, leftValue: p.value, rightValue: best.q.value });
        }
        return differences;
    }
    function extractFacts(text) {
        return sentenceSplit(text).slice(0, MAX_CLAIM_SENTENCES).map(claim => ({ claim, subject: '', predicate: '', polarity: polarity(claim), numbers: extractNumbers(claim),
            sentiment: { label: 'NEUTRAL', score: 0 } }));
    }
    function compareClaims(a, b) {
        if (!a || !b) return null;
        const structuralA = stripCached(a.claim).replace(NUMBER_IN_CLAIM, ' ');
        const structuralB = stripCached(b.claim).replace(NUMBER_IN_CLAIM, ' ');
        const alignment = textSimilarity(structuralA, structuralB);
        if (alignment < RULES.alignment) return null;
        const reasons = [];
        if (alignment >= RULES.polarityAlignment && a.polarity !== b.polarity) reasons.push({ kind: 'polarity', detail: '相近声明的肯定 / 否定表达不同，需核对原文与语境' });
        const numbers = numericDifferences(a.claim, b.claim);
        if (numbers.length) reasons.push({ kind: 'number', detail: '相近指标的数值不同，需核对时间、单位和口径', values: numbers });
        return { alignment, kind: reasons.length ? 'conflict' : 'agree', reasons };
    }
    function groupFacts(allFacts, relationOf) {
        const parent = allFacts.map((_, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
        for (let i = 0; i < allFacts.length; i++) for (let j = i + 1; j < allFacts.length; j++) if (allFacts[i].sourceIdx !== allFacts[j].sourceIdx && relationOf(i, j)) parent[find(j)] = find(i);
        const groups = new Map();
        allFacts.forEach((fact, i) => { const root = find(i); if (!groups.has(root)) groups.set(root, []); groups.get(root).push({ idx: i, ...fact }); });
        return [...groups.values()].sort((a, b) => b.length - a.length || a[0].claim.localeCompare(b[0].claim));
    }
    // Deterministic cross-source graph; no same-source duplicate votes.
    function alignClaims(allFacts) { const facts = Array.isArray(allFacts) ? allFacts : []; return groupFacts(facts, (i, j) => compareClaims(facts[i], facts[j])); }
    function shareToken(a, b) { if (!a.size || !b.size) return false; const [small, large] = a.size <= b.size ? [a, b] : [b, a]; for (const token of small) if (large.has(token)) return true; return false; }
    function styleRisk(sources) {
        const signals = (sources || []).map(s => {
            const text = s.title + ' ' + s.snippet, tokens = tokenize(text), sents = sentenceSplit(text);
            if (tokens.length < 20 || sents.length < 3) return { source: s.publisher, score: 0, applicable: false, reasons: ['文本过短，不评估风格'] };
            const ttr = new Set(tokens).size / tokens.length, lengths = sents.map(s => s.length), avg = mean(lengths), cv = Math.sqrt(mean(lengths.map(v => (v - avg) ** 2))) / (avg || 1);
            const reasons = [], templates = (text.match(/in conclusion|furthermore|moreover|综上所述|总而言之/gi) || []).length;
            if (ttr < .35) reasons.push('词元重复较多');
            if (cv < .25) reasons.push('句长较均匀');
            if (templates >= 2) reasons.push('模板短语较多');
            return { source: s.publisher, score: round(reasons.length / 3), applicable: true, reasons };
        });
        const valid = signals.filter(s => s.applicable), score = mean(valid.map(s => s.score));
        return { score, signals, confidence: Math.round(score * 100), riskTag: valid.length ? '文本风格提示（非AI作者概率）' : '文本不足，未评估风格',
            correctionFactor: 1, perSourceScores: signals.map(s => Math.round(s.score * 100)), officialExemptions: [], allAIGenerated: false, needManualReview: false };
    }
    function objectiveWarnings(sources, now) {
        const warnings = [], reference = new Date(now).getTime();
        const topics = /永动机|地平论|水变油|flat.?earth|perpetual.motion/gi;
        const debunk = /辟谣|反驳|否认|不实|并非|不存在|\b(?:refut\w*|debunk\w*|deny|denies|denied|false|myth\w*|not)\b/i;
        (sources || []).forEach((s, i) => {
            for (const claim of sentenceSplit(s.title + '。' + s.snippet)) {
                const matches = claim.match(topics);
                if (matches && !debunk.test(claim)) warnings.push({ sourceIdx: i, kind: 'topic', detail: '涉及高风险主题，需检索原始证据：' + [...new Set(matches)].join('、') });
            }
            if (s.rawPublishedAt && !s.publishedAt) warnings.push({ sourceIdx: i, kind: 'invalid_date', detail: '发布时间格式无效或存在歧义，按未知处理' });
            if (s.publishedAt && Date.parse(s.publishedAt) > reference) warnings.push({ sourceIdx: i, kind: 'future_date', detail: '发布时间晚于评估时间，需核对时区和数据来源' });
            if (s.publicationDateConflict) warnings.push({ sourceIdx: i, kind: 'date_conflict', detail: '同一URL在不同检索结果中的发布时间不一致' });
        });
        return warnings;
    }
    function evidenceLevel(status) {
        const values = {
            INSUFFICIENT_EVIDENCE: ['证据不足', '#777777'], CONFLICTING_EVIDENCE: ['存在待核对差异', '#c05621'],
            CONSISTENT_EVIDENCE: ['来源描述较一致', '#267347'], UNALIGNED_EVIDENCE: ['尚未形成交叉印证', '#947300']
        };
        const [label, color] = values[status] || values.INSUFFICIENT_EVIDENCE;
        return { level: status, label, color };
    }
    function evaluateSources(inputs, options = {}) {
        options = options || {};
        const now = options.now ? new Date(options.now) : new Date();
        if (!Number.isFinite(now.getTime())) throw new TypeError('Invalid evaluation time');
        const normalized = normalizeSources(inputs), sources = normalized.sources.slice(0, SOURCE_CAP);
        const texts = sources.map(s => s.title + ' ' + s.snippet), textTokens = texts.map(tokenizeCached), snippetTokens = sources.map(s => tokenize(s.snippet));
        const tfidf = computeTFIDF(texts), titleTFIDF = computeTFIDF(sources.map(s => s.title)), pairwise = [];
        for (let i = 0; i < sources.length; i++) for (let j = i + 1; j < sources.length; j++) pairwise.push({ a: i, b: j, sourceA: sources[i].publisher, sourceB: sources[j].publisher,
            fullSim: cosine(tfidf.vectors[i].normalizedVector, tfidf.vectors[j].normalizedVector), titleSim: cosine(titleTFIDF.vectors[i].normalizedVector, titleTFIDF.vectors[j].normalizedVector),
            jaccard: jaccard(textTokens[i], textTokens[j]), titleLev: paraphraseScore(sources[i].title, sources[j].title) });
        const allFacts = sources.flatMap((s, sourceIdx) => extractFacts(s.title + '。' + s.snippet).map(f => ({ ...f, sourceIdx, sourceName: s.publisher })));
        // Compare each cross-source claim pair once; a disjoint-token pair cannot
        // reach the alignment threshold, so its similarity is skipped (same output).
        const structuralTokens = allFacts.map(f => new Set(tokenizeCached(stripPolarity(f.claim).replace(NUMBER_IN_CLAIM, ' '))));
        const relationCache = new Map(), relationStride = allFacts.length;
        const relationOf = (i, j) => {
            const key = i * relationStride + j;
            let relation = relationCache.get(key);
            if (relation === undefined) { relation = shareToken(structuralTokens[i], structuralTokens[j]) ? compareClaims(allFacts[i], allFacts[j]) : null; relationCache.set(key, relation); }
            return relation;
        };
        const claimGroups = groupFacts(allFacts, relationOf), conflicts = [], relations = [];
        // The graph may link through a third claim; evaluate direct edges rather than assuming transitivity.
        for (const group of claimGroups) for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
            if (group[i].sourceIdx === group[j].sourceIdx) continue;
            const relation = relationCache.get(group[i].idx * relationStride + group[j].idx);
            if (!relation) continue;
            const edge = { ...relation, sourceA: group[i].sourceIdx, sourceB: group[j].sourceIdx, claimA: group[i].claim, claimB: group[j].claim };
            relations.push(edge);
            if (edge.kind === 'conflict') conflicts.push(edge);
        }
        const verdict = claimGroups.map(items => {
            const keys = new Set(items.map(f => f.sourceIdx + '\u0000' + f.claim)), indices = new Set(items.map(f => f.sourceIdx));
            const edges = relations.filter(edge => keys.has(edge.sourceA + '\u0000' + edge.claimA) && keys.has(edge.sourceB + '\u0000' + edge.claimB));
            return { items, score: mean(edges.map(e => e.alignment)), kind: indices.size < 2 ? 'unique' : edges.some(e => e.kind === 'conflict') ? 'conflict' : edges.length ? 'agree' : 'mixed' };
        });
        const consensus = { agree: 0, disagree: 0, mixed: 0, unique: 0, total: verdict.length };
        for (const v of verdict) consensus[v.kind === 'conflict' ? 'disagree' : v.kind]++;
        const contentClusters = new Map();
        sources.forEach((s, i) => {
            const tokens = snippetTokens[i], copied = tokens.length >= 20 ? tokens.join(' ') : '';
            const key = copied || 'short:' + i;
            if (!contentClusters.has(key)) contentClusters.set(key, []);
            contentClusters.get(key).push(i);
        });
        const copyGroups = [...contentClusters.values()].filter(g => g.length > 1);
        const publishers = new Set(sources.map(s => s.publisherHost).filter(Boolean));
        const independentSourceCount = Math.min(publishers.size, contentClusters.size);
        const temporal = temporalDetails(sources, now), perSourceCred = sources.map(sourceCredibility), warnings = objectiveWarnings(sources, now);
        const validTexts = snippetTokens.filter(tokens => tokens.length >= 8).length;
        const hasEnoughEvidence = independentSourceCount >= 2 && validTexts >= 2;
        const dimCredibility = mean(perSourceCred.map(s => s.overall)), dimIntegrity = mean(perSourceCred.map(s => s.integrity));
        const dimContent = mean(pairwise.map(p => .7 * p.fullSim + .3 * p.titleSim));
        const aligned = relations.filter(r => r.kind === 'agree').length;
        const relationScore = relations.length ? aligned / relations.length : 0;
        const layer1 = .545 * dimCredibility + .364 * temporal.score + .091 * dimIntegrity;
        const layer2 = .75 * dimContent + .25 * relationScore;
        const coverage = { diversity: clamp(independentSourceCount / 2), text: sources.length ? validTexts / sources.length : 0,
            dates: temporal.score, alignment: allFacts.length ? new Set(relations.flatMap(r => [r.sourceA + ':' + r.claimA, r.sourceB + ':' + r.claimB])).size / allFacts.length : 0 };
        const layer3 = .4 * coverage.diversity + .3 * coverage.text + .2 * coverage.alignment + .1 * coverage.dates;
        const base = RULES.provenance * layer1 + RULES.agreement * layer2 + RULES.coverage * layer3;
        // Abstention is a status, not an artificial "false" score or probability.
        const status = !hasEnoughEvidence ? 'INSUFFICIENT_EVIDENCE' : conflicts.length ? 'CONFLICTING_EVIDENCE' : aligned && dimContent >= .45 ? 'CONSISTENT_EVIDENCE' : 'UNALIGNED_EVIDENCE';
        const warningTags = [];
        if (normalized.sources.length > SOURCE_CAP) warningTags.push('仅比对前4个规范化来源，其他来源尚未评估');
        if (!hasEnoughEvidence) warningTags.push('独立来源或有效文本不足');
        if (normalized.duplicates.length) warningTags.push('已合并重复URL来源');
        if (copyGroups.length) warningTags.push('检测到相同片段，保守减少独立证据计数');
        if (temporal.missingDateCount) warningTags.push('部分发布时间未知');
        if (temporal.gapHours > 72) warningTags.push('发布时间跨度较大，请核对事件背景');
        if (conflicts.length) warningTags.push('否定关系或数字口径存在待核对差异');
        warningTags.push(...new Set(warnings.map(w => w.detail)));
        const style = styleRisk(sources), truthLevel = evidenceLevel(status), finalScore = round(base);
        const limitation = '词面与规则基线；来源独立性仅由域名和片段近似，未验证真实传播链；不输出真假概率。';
        return { schemaVersion: VERSION, algorithmVersion: VERSION, evaluatedAt: now.toISOString(), status, scoreMeaning: '证据质量与描述一致性的规则分数，非真实性概率',
            sources, unassessedSourceCount: Math.max(0, normalized.sources.length - SOURCE_CAP), duplicates: normalized.duplicates, independentSourceCount, independenceVerified: false, copyGroups,
            pairwise, sentiments: sources.map(() => ({ avg: 0, pos: 0, neg: 0, neu: 0 })), claimGroups, relations, verdict, consensus, coherence: mean(pairwise.map(p => p.fullSim)),
            truthLevel, finalScore, baseScore: finalScore, dimensions: { credibility: dimCredibility, temporal: temporal.score, integrity: dimIntegrity, content: dimContent, internalContradiction: relationScore },
            layer3SubScores: coverage, layerMeta: { layer1_score: layer1, layer2_score: layer2, layer3_score: layer3, ai_confidence: style.confidence,
                ai_risk_tag: style.riskTag, ai_correction_factor: 1, base_total: finalScore, final_total: finalScore },
            styleRisk: style, temporal, warnings, warningTags, needManualReview: status !== 'CONSISTENT_EVIDENCE' || warnings.length > 0, forceFake: false,
            conflictList: conflicts.map(c => c.reasons.map(r => r.detail).join('；')), conflicts, perSourceCred, limitation, ruleConfig: { ...RULES } };
    }
    function toReport(result, query = '') {
        return { query, algorithmVersion: VERSION, evaluatedAt: result.evaluatedAt, status: result.status, scoreMeaning: result.scoreMeaning,
            sources: result.sources.map(s => ({ ...s })), scores: {
                layer1: { label: '来源与元信息', weight: .55, score: result.layerMeta.layer1_score, subScores: { sourceCredibility: result.dimensions.credibility, temporalConsistency: result.dimensions.temporal, dataIntegrity: result.dimensions.integrity } },
                layer2: { label: '描述一致性与差异', weight: .20, score: result.layerMeta.layer2_score, subScores: { contentConsistency: result.dimensions.content, internalContradiction: result.dimensions.internalContradiction } },
                layer3: { label: '证据覆盖', weight: .25, score: result.layerMeta.layer3_score, subScores: result.layer3SubScores },
                aiRiskCorrection: { label: '文本风格提示（不参与评分）', factor: 1, confidence: result.styleRisk.confidence, riskTag: result.styleRisk.riskTag }
            }, totalScore: result.finalScore, baseScore: result.baseScore, truthLevel: result.status, truthLabel: result.truthLevel.label, truthColor: result.truthLevel.color,
            conflicts: result.conflicts.map((c, i) => ({ id: 'CF-' + (i + 1), description: c.claimA + ' ↔ ' + c.claimB, severity: 'review', involvedSources: [c.sourceA, c.sourceB], reasons: c.reasons })),
            conflictCount: result.conflicts.length, aiSummary: { overallPercent: result.styleRisk.score, riskTag: result.styleRisk.riskTag, correctionFactor: 1,
                sourcesFlaggedAI: result.styleRisk.signals.filter(s => s.applicable && s.score >= .6).map(s => ({ sourceName: s.source, aiPercent: s.score })) },
            pairwiseMatrix: result.pairwise.map(p => ({ sourceA: p.sourceA, sourceB: p.sourceB, similarity: p.fullSim, titleSimilarity: p.titleSim })),
            independentSourceCount: result.independentSourceCount, independenceVerified: false, warningTags: result.warningTags.slice(), needManualReview: result.needManualReview, forceFake: false,
            conclusion: result.truthLevel.label + '。' + result.scoreMeaning + '。' + result.limitation, evaluation: result };
    }
    function sourceKey(sources) { return JSON.stringify(normalizeSources(sources).sources); }
    return Object.freeze({ VERSION, RULES, tokenize, sentenceSplit, buildVocab, bagOfWords, cosine, jaccard, levenshtein, paraphraseScore,
        computeTFIDF, projectTo3D, canonicalizeUrl, hostname, matchesDomain, parseDate, normalizeSource, normalizeSources, sourceCredibility, scoreSourceCredibility,
        temporalDetails, scoreTemporalConsistency, scoreDataIntegrity, extractNumbers, polarity, extractFacts, compareClaims, alignClaims, styleRisk,
        objectiveWarnings, evidenceLevel, evaluateSources, toReport, sourceKey, textSimilarity, numericDifferences });
});
