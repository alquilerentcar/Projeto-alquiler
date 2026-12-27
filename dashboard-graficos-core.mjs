// Contas e desenho dos gráficos do Dashboard. Sem acesso ao banco: recebe as locações já carregadas.
const FUSO = 'America/Manaus';
const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });

// "2026-12-27" no fuso de Manaus a partir de qualquer data.
export const diaDe = (valor) => {
  const d = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(d.getTime()) ? null : fmtDia.format(d);
};
const somaDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
export const intervaloDias = (de, ate) => {
  const lista = [];
  for (let d = de; d <= ate; d = somaDias(d, 1)) lista.push(d);
  return lista;
};
export const rotuloDia = (dia) => dia.slice(8, 10) + '/' + dia.slice(5, 7);
export const rotuloLongo = (dia) => rotuloDia(dia) + '/' + dia.slice(0, 4);

const contaPorDia = (datas) => {
  const mapa = new Map();
  for (const v of datas) {
    const d = v && diaDe(v);
    if (d) mapa.set(d, (mapa.get(d) || 0) + 1);
  }
  return mapa;
};
const validas = (locacoes) => locacoes.filter((l) => l.status !== 'Cancelada' && l.data_inicio);

// Locações fechadas = contratos que começaram naquele dia.
export function fechadasPorDia(locacoes, dias) {
  const mapa = contaPorDia(validas(locacoes).map((l) => l.data_inicio));
  return dias.map((d) => ({ dia: d, valor: mapa.get(d) || 0 }));
}
// Encerradas = contratos encerrados, pela data final registrada (que pode ser a prevista).
export function encerradasPorDia(locacoes, dias, hoje) {
  const mapa = contaPorDia(locacoes.filter((l) => l.status === 'Encerrada' && l.data_fim && diaDe(l.data_fim) <= hoje).map((l) => l.data_fim));
  return dias.map((d) => ({ dia: d, valor: mapa.get(d) || 0 }));
}
// Quantas locações estavam valendo em cada dia (ocupação da frota).
export function ativasPorDia(locacoes, dias, hoje) {
  const faixas = validas(locacoes).map((l) => {
    const ini = diaDe(l.data_inicio);
    let fim = l.status === 'Encerrada' && l.data_fim ? diaDe(l.data_fim) : hoje;
    if (fim > hoje) fim = hoje;
    return [ini, fim];
  });
  return dias.map((d) => ({ dia: d, valor: faixas.filter(([a, b]) => a <= d && d <= b).length }));
}
export function mediaMovel(serie, janela = 7) {
  return serie.map((p, i) => {
    const trecho = serie.slice(Math.max(0, i - janela + 1), i + 1);
    return { dia: p.dia, valor: trecho.reduce((s, x) => s + x.valor, 0) / trecho.length };
  });
}
const segunda = (dia) => {
  const dow = new Date(Date.parse(dia + 'T12:00:00Z')).getUTCDay();
  return somaDias(dia, -((dow + 6) % 7));
};
// Locações fechadas por semana (a semana começa na segunda-feira).
export function fechadasPorSemana(locacoes, dias) {
  const mapa = new Map();
  for (const p of fechadasPorDia(locacoes, dias)) {
    const s = segunda(p.dia);
    mapa.set(s, (mapa.get(s) || 0) + p.valor);
  }
  return [...mapa].sort(([a], [b]) => (a < b ? -1 : 1)).map(([dia, valor]) => ({ dia, valor }));
}
export const NOMES_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export function fechadasPorDiaDaSemana(locacoes, dias) {
  const total = Array(7).fill(0);
  for (const p of fechadasPorDia(locacoes, dias)) total[new Date(Date.parse(p.dia + 'T12:00:00Z')).getUTCDay()] += p.valor;
  return NOMES_SEMANA.map((nome, i) => ({ dia: nome, valor: total[i] }));
}
export function maior(serie) {
  let melhor = null;
  for (const p of serie) if (p.valor > 0 && (!melhor || p.valor > melhor.valor)) melhor = p;
  return melhor;
}

const NS = 'http://www.w3.org/2000/svg';
const el = (nome, atributos = {}, texto) => {
  const e = document.createElementNS(NS, nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, String(v));
  if (texto != null) e.textContent = texto;
  return e;
};
const bonito = (max) => {
  if (max <= 4) return 4;
  const passo = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * passo >= max) return m * passo;
  return max;
};

// Gráfico de linhas simples e acessível. series: [{nome, cor, pontos:[{dia, valor}], tracejado?, area?}]
export function graficoLinha(series, { largura = 640, altura = 190, descricao = 'Gráfico', formato = (d) => rotuloDia(d), unidade = '' } = {}) {
  const m = { e: 34, d: 10, t: 12, b: 24 };
  const svg = el('svg', { viewBox: `0 0 ${largura} ${altura}`, role: 'img', 'aria-label': descricao, class: 'dg-svg', preserveAspectRatio: 'xMidYMid meet' });
  const base = series.find((s) => s.pontos.length) || { pontos: [] };
  const n = base.pontos.length;
  const topo = bonito(Math.max(1, ...series.flatMap((s) => s.pontos.map((p) => p.valor))));
  const x = (i) => m.e + (n <= 1 ? (largura - m.e - m.d) / 2 : (i * (largura - m.e - m.d)) / (n - 1));
  const y = (v) => m.t + (1 - v / topo) * (altura - m.t - m.b);
  for (let i = 0; i <= 4; i++) {
    const v = (topo / 4) * i, yy = y(v);
    svg.append(el('line', { x1: m.e, x2: largura - m.d, y1: yy, y2: yy, class: 'dg-grade' }));
    svg.append(el('text', { x: m.e - 6, y: yy + 3.5, class: 'dg-eixo', 'text-anchor': 'end' }, Number.isInteger(v) ? v : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })));
  }
  const nRot = Math.min(6, n);
  for (let k = 0; k < nRot; k++) {
    const i = nRot === 1 ? 0 : Math.round((k * (n - 1)) / (nRot - 1));
    svg.append(el('text', { x: x(i), y: altura - 6, class: 'dg-eixo', 'text-anchor': k === 0 ? 'start' : k === nRot - 1 ? 'end' : 'middle' }, formato(base.pontos[i].dia)));
  }
  for (const s of series) {
    if (!s.pontos.length) continue;
    const pts = s.pontos.map((p, i) => `${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`);
    if (s.area) svg.append(el('polygon', { points: `${x(0).toFixed(1)},${y(0)} ${pts.join(' ')} ${x(s.pontos.length - 1).toFixed(1)},${y(0)}`, fill: s.cor, opacity: 0.12 }));
    svg.append(el('polyline', { points: pts.join(' '), fill: 'none', stroke: s.cor, 'stroke-width': s.tracejado ? 1.6 : 2.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...(s.tracejado ? { 'stroke-dasharray': '5 4' } : {}) }));
  }
  const principal = series[0];
  if (principal && principal.pontos.length) {
    const pico = maior(principal.pontos);
    if (pico) {
      const i = principal.pontos.indexOf(pico);
      svg.append(el('circle', { cx: x(i), cy: y(pico.valor), r: 4, fill: principal.cor, stroke: '#fff', 'stroke-width': 1.5 }));
      const perto = x(i) > largura - 80, esq = x(i) < m.e + 60;
      svg.append(el('text', { x: perto ? x(i) + 2 : esq ? x(i) - 2 : x(i), y: y(pico.valor) - 8, class: 'dg-pico', 'text-anchor': perto ? 'end' : esq ? 'start' : 'middle' }, `${Number.isInteger(pico.valor) ? pico.valor : pico.valor.toFixed(1)} · ${formato(pico.dia)}`));
    }
    principal.pontos.forEach((p, i) => {
      const alvo = el('circle', { cx: x(i), cy: y(p.valor), r: 7, fill: 'transparent', class: 'dg-alvo' });
      alvo.append(el('title', {}, `${formato(p.dia)}: ${Number.isInteger(p.valor) ? p.valor : p.valor.toFixed(1)}${unidade}`));
      svg.append(alvo);
    });
  }
  return svg;
}

// Barras simples (dias da semana).
export function graficoBarras(pontos, { largura = 320, altura = 150, cor = '#1d6fd8', descricao = 'Gráfico de barras' } = {}) {
  const svg = el('svg', { viewBox: `0 0 ${largura} ${altura}`, role: 'img', 'aria-label': descricao, class: 'dg-svg' });
  const topo = Math.max(1, ...pontos.map((p) => p.valor)), larg = (largura - 20) / pontos.length;
  pontos.forEach((p, i) => {
    const h = (p.valor / topo) * (altura - 44), xx = 10 + i * larg;
    const barra = el('rect', { x: xx + 5, y: altura - 24 - h, width: larg - 10, height: Math.max(h, p.valor ? 2 : 0), rx: 3, fill: cor, opacity: p.valor === topo ? 1 : 0.55 });
    barra.append(el('title', {}, `${p.dia}: ${p.valor}`));
    svg.append(barra, el('text', { x: xx + larg / 2, y: altura - 8, class: 'dg-eixo', 'text-anchor': 'middle' }, p.dia), el('text', { x: xx + larg / 2, y: altura - 28 - h, class: 'dg-pico', 'text-anchor': 'middle' }, p.valor || ''));
  });
  return svg;
}
