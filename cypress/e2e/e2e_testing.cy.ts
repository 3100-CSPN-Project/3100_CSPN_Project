//Although these E2E tests only on the homepage-to-game flow,
//Similar tests could have been performed on navigating to players
//and teams if more time was given.

describe('Homepage to Upcoming Game Flow', () => {
  context('View upcoming games using homepage navigation', () => {
    beforeEach(() => {});
    it("GIVEN I am visiting CSPN's home page AND I can view the Upcoming Games Row", () => {});
    it('WHEN the user clicks on a game in the Upcoming games tab', () => {
      cy.visit('http://localhost:5173');
      //Outer component is visible and correct
      cy.get('[data-testid=GamePreviewRow]').first().should('be.visible');
      cy.get('[data-testid=GamePreviewRow]')
        .first()
        .should('contain.text', 'Upcoming Games');
      //GameCard is present and clickable
      cy.get('[data-testid=GameCard').first().should('be.visible');
      cy.get('[data-testid=GameCard').first().click();
      //Clicking leads us to the GamePage, which contains a GameBoxScore
      //and data on a game preview
      cy.get('[data-testid=GameBoxScore]').should('be.visible');
      cy.get('[data-testid=GameBoxScore]').should('contain.text', 'Preview');
    });
  });
});

describe('Homepage to Past Game Flow', () => {
  context('View past games using homepage navigation', () => {
    beforeEach(() => {});
    it("GIVEN I am visiting CSPN's home page AND I can view the Past Games Row", () => {});
    it('WHEN the user clicks on a game in the Past games tab', () => {
      cy.visit('http://localhost:5173');
      //Outer component is visible and correct
      cy.get('[data-testid=GamePreviewRow]').eq(1).should('be.visible');
      cy.get('[data-testid=GamePreviewRow]')
        .eq(1)
        .should('contain.text', 'Past Games');
      //GameCard is present and clickable (Use index 3 to match with the Past Games row)
      cy.get('[data-testid=GameCard').eq(3).should('be.visible');
      cy.get('[data-testid=GameCard').eq(3).click();
      //Clicking leads us to the GamePage, which contains a GameBoxScore
      //and data on a past game
      cy.get('[data-testid=GameBoxScore]').should('be.visible');
      cy.get('[data-testid=GameBoxScore]').should('contain.text', 'Final');
    });
  });
});
