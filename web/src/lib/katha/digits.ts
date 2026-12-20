/** Numbers typed on an Indian-language keyboard, as 0 to 9: "९८" and "౯౮" are both "98". */
export function asciiDigits(text: string): string {
  return text.replace(/\p{Nd}/gu, (d) => {
    // Every script keeps its ten digits in a row, so count back to its zero.
    const code = d.codePointAt(0)!;
    let zero = code;
    while (code - zero < 9 && /\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
    return String(code - zero);
  });
}
