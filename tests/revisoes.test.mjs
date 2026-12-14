import test from 'node:test';import assert from 'node:assert/strict';
import {faltaTexto,intervaloTexto,dataBr} from '../revisoes.mjs';
test('texto do que falta',()=>{assert.equal(faltaTexto({situacao:'proxima',falta_km:800,falta_dias:20}).replace(/\s/g,' '),'faltam 800 km · faltam 20 dia(s)');assert.equal(faltaTexto({situacao:'vencida',falta_km:-1200,falta_dias:null}).replace(/\s/g,' '),'passou 1.200 km');assert.equal(faltaTexto({situacao:'sem_historico'}),'sem registro');});
test('intervalo e data',()=>{assert.equal(intervaloTexto({intervalo_km:10000,intervalo_meses:6}).replace(/\s/g,' '),'a cada 10.000 km ou 6 meses');assert.equal(intervaloTexto({intervalo_meses:24}),'a cada 24 meses');assert.equal(dataBr('2026-12-14'),'14/12/2026');});
