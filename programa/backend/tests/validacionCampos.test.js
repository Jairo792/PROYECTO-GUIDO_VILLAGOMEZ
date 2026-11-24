import test from 'node:test';
import assert from 'node:assert/strict';
import {
  errorAlfanumerico,
  errorCodigo,
  errorDecimal,
  errorDocumento,
  errorEntero,
  errorEnum,
  errorFecha,
  errorLugar,
  errorNombre,
  errorTelefono,
} from '../src/services/validacionCampos.js';

test('errorNombre acepta nombres reales y rechaza números', () => {
  assert.equal(errorNombre('María José'), null);
  assert.equal(errorNombre("O'Connor"), null);
  assert.equal(errorNombre('De la Cruz-Paz'), null);
  assert.equal(errorNombre('Prof. Núñez'), null);
  assert.equal(errorNombre(''), null);

  assert.match(errorNombre('Juan123'), /solo puede contener letras/);
  assert.match(errorNombre('Ana #1'), /solo puede contener letras/);
  assert.match(errorNombre('123'), /solo puede contener letras/);
});

test('errorNombre respeta la longitud máxima', () => {
  assert.match(
    errorNombre('A'.repeat(101), { campo: 'El nombre', max: 100 }),
    /no puede superar 100 caracteres/
  );
});

test('errorDocumento exige solo números para cédula', () => {
  assert.equal(errorDocumento('8123543'), null);
  assert.equal(errorDocumento('12345678', { campo: 'El documento', tipoDocumento: 'Cédula de Identidad' }), null);

  assert.match(errorDocumento('81235AB'), /solo números/);
  assert.match(errorDocumento('12.345.678'), /solo números/);
  assert.match(errorDocumento('123'), /al menos 4 dígitos/);
  assert.match(errorDocumento('x'.repeat(30), { campo: 'El documento', max: 20 }), /no puede superar 20/);
});

test('errorDocumento permite letras en pasaporte', () => {
  assert.equal(errorDocumento('AB123456', { campo: 'El documento', tipoDocumento: 'Pasaporte' }), null);
  assert.match(
    errorDocumento('AB 123', { campo: 'El documento', tipoDocumento: 'Pasaporte' }),
    /letras, números y guiones/
  );
});

test('errorTelefono acepta formatos válidos y rechaza letras', () => {
  assert.equal(errorTelefono('71234567'), null);
  assert.equal(errorTelefono('+591 712-34567'), null);
  assert.equal(errorTelefono(''), null);

  assert.match(errorTelefono('71234ABC'), /entre 6 y 15 dígitos/);
  assert.match(errorTelefono('123'), /entre 6 y 15 dígitos/);
});

test('errorCodigo permite letras, números y guiones', () => {
  assert.equal(errorCodigo('DEMO26-4A-014'), null);
  assert.equal(errorCodigo('80123456'), null);
  assert.match(errorCodigo('COD 1'), /solo puede contener letras, números/);
  assert.match(errorCodigo('COD@1'), /solo puede contener letras, números/);
  assert.match(errorCodigo('AB'), /al menos 3/);
});

test('errorAlfanumerico valida aulas y números de certificado', () => {
  assert.equal(errorAlfanumerico('Aula 1A'), null);
  assert.equal(errorAlfanumerico('Sala Música'), null);
  assert.equal(errorAlfanumerico('S/N'), null);
  assert.match(errorAlfanumerico('Aula <script>'), /solo puede contener letras, números/);
});

test('errorEntero rechaza letras y decimales', () => {
  assert.equal(errorEntero('2026', { campo: 'La gestión', min: 1900, max: 2100 }), null);
  assert.match(errorEntero('2026a'), /número entero/);
  assert.match(errorEntero('20.26'), /número entero/);
  assert.match(
    errorEntero('1800', { campo: 'La gestión', min: 1900, max: 2100 }),
    /mayor o igual a 1900/
  );
  assert.match(errorEntero('-2026', { campo: 'La gestión' }), /no puede ser negativo/);
});

test('errorDecimal acepta punto o coma y rechaza letras', () => {
  assert.equal(errorDecimal('110.5', { campo: 'El coeficiente', min: 0, max: 300 }), null);
  assert.equal(errorDecimal('110,5', { campo: 'El coeficiente', min: 0, max: 300 }), null);
  assert.match(errorDecimal('alto'), /debe ser un número/);
  assert.match(
    errorDecimal('350', { campo: 'El coeficiente', min: 0, max: 300 }),
    /menor o igual a 300/
  );
  assert.match(errorDecimal('-1.5', { campo: 'El coeficiente' }), /no puede ser negativo/);
});

test('errorFecha valida calendario, futuro y año mínimo', () => {
  assert.equal(errorFecha('2012-05-10'), null);
  assert.match(errorFecha('2012-02-31'), /no existe en el calendario/);
  assert.match(errorFecha('10/05/2012'), /formato AAAA-MM-DD/);
  assert.match(errorFecha('2999-01-01'), /no puede ser futura/);
  assert.match(errorFecha('1899-01-01'), /anterior a 1900/);
  assert.equal(errorFecha('2099-01-01', { campo: 'La fecha', noFutura: false }), null);
});

test('errorLugar acepta lugares con números y rechaza símbolos raros', () => {
  assert.equal(errorLugar('Zona 14 de Septiembre'), null);
  assert.equal(errorLugar('Villa 1° de Mayo'), null);
  assert.equal(errorLugar('Av. 6 de Agosto #123'), null);
  assert.match(errorLugar('Zona @@'), /caracteres no permitidos/);
});

test('errorEnum valida listas cerradas', () => {
  assert.equal(errorEnum('Femenino', ['Femenino', 'Masculino'], 'El sexo'), null);
  assert.match(errorEnum('Otro', ['Femenino', 'Masculino'], 'El sexo'), /debe ser uno de/);
});
