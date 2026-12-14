// Orçamento de cliente de fora: sai em nome do cliente (com CNPJ) e o total fica com ele.
import assert from 'node:assert/strict';
import {montarOrcamento} from '../orcamento-core.mjs';
const base={empresa:{razao_social:'TEMPO DA MECANICA LTDA',cnpj:'12345678000199'},rateio:{corretiva:50,preventiva:0},veiculo:null,locadora:null,responsavel:null,
 manutencao:{numero:42,placa:'ABC1D23',veiculo:'HILUX 2020',tipo:'preventiva',motivo:'Revisão',entrada_em:'2026-12-11T12:00:00Z',cliente_externo:'EMPRESA X'},
 linhas:[{tipo:'peca',descricao:'Filtro',quantidade:1,unidade:'UN',valor_unitario:155,total:155,natureza:'preventiva',pct_locatario:0,valor_locatario:0},
  {tipo:'servico',descricao:'Mão de obra',quantidade:1,valor_unitario:100,total:100,natureza:'preventiva',pct_locatario:0,valor_locatario:0}],
 totais:{pecas:155,servicos:100,geral:255,locatario:0,empresa:255}};
const o=montarOrcamento({...base,fora:true,margem_fora:55,cliente:{nome:'EMPRESA X LTDA',documento:'11222333000181',telefone:'92999990000',email:'x@empresa.com',cadastrado:true},
 recebivel:{vencimento:'2026-12-20',valor:255}});
assert.equal(o.cliente.nome,'EMPRESA X LTDA');
assert.deepEqual(o.cliente.linhas,['CNPJ 11.222.333/0001-81','Tel. (92) 99999-0000 · x@empresa.com']);
assert.ok(o.cabecalho.some(([k,v])=>k==='Cliente'&&v==='EMPRESA X LTDA'));
assert.equal(o.locatario,null);
assert.equal(o.totais.at(-1)[0],'Total a pagar pelo cliente');assert.equal(o.totais.at(-1)[1].replace(/\s/g,' '),'R$ 255,00');
assert.match(o.regra,/20\/12\/2026/);
assert.equal(o.linhas[0].locatario,'Cliente');
// Sem cadastro: só o nome, sem bloco quebrado.
const s=montarOrcamento({...base,fora:true,cliente:{nome:'EMPRESA X',cadastrado:false}});
assert.deepEqual(s.cliente.linhas,[]);
// Manutenção comum continua igual (sem bloco de cliente).
const c=montarOrcamento({...base,manutencao:{...base.manutencao,cliente_externo:null}});
assert.equal(c.cliente,null);assert.ok(c.cabecalho.some(([k])=>k==='Locatário'));
console.log('oficina-cliente-fora ok');

// Desconto: subtotal, desconto com motivo e total já descontado.
{const d=montarOrcamento({...base,fora:true,cliente:{nome:'SUB CITRA'},manutencao:{...base.manutencao,desconto_motivo:'negociação'},totais:{pecas:0,servicos:957.5,bruto:957.5,desconto:400,geral:557.5,locatario:0,empresa:557.5}});
 const t=Object.fromEntries(d.totais.map(([k,v])=>[k,v.replace(/\s/g,' ')]));
 assert.equal(t['Subtotal'],'R$ 957,50');assert.equal(t['Desconto (negociação)'],'- R$ 400,00');assert.equal(t['Total da manutenção'],'R$ 557,50');assert.equal(t['Total a pagar pelo cliente'],'R$ 557,50');}
