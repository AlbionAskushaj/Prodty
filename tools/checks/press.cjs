/**
 * Presses a tree's name sign as a person does: a real press where the sign is now. The signs swing on
 * their ropes, and Playwright's own click waits for a thing to stand still. Fails if something covers it.
 */
async function pressSign(page, nth = 0) {
  const sign = page.locator('.tree-tag').nth(nth)
  await sign.waitFor()
  const spot = await sign.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const top = document.elementFromPoint(x, y)
    return { x, y, clear: el.contains(top), top: top?.className }
  })
  if (!spot.clear) throw new Error(`the sign is covered by ${spot.top}`)
  await page.mouse.click(spot.x, spot.y)
}

module.exports = { pressSign }
