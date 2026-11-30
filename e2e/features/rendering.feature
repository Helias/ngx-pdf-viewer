Feature: Rendering
  The text layer, link targets, rotation, page borders and search.

  Scenario: JPEG 2000 images are decoded
    Given the viewer is loaded with the JPEG 2000 document
    Then the centre of the canvas of page 1 is 0, 128, 255

  Scenario: render-text builds a text layer and emits text-layer-rendered
    Given the viewer is loaded
    Then text-layer-rendered was emitted for page 1
    And the text layer of page 1 shows "alpha marker text"

  Scenario: render-text=false skips the text layer, also when toggled at runtime
    Given the viewer is loaded with:
      | renderText | false |
    Then there is no text in the text layer
    And text-layer-rendered was emitted 0 times
    When I set renderText to true
    Then the text layer of page 1 shows "alpha marker text"
    When I set renderText to false
    And the viewer settles
    Then there is no text in the text layer

  Scenario Outline: external-link-target=<target> sets target=<expected>
    Given the viewer is loaded with:
      | externalLinkTarget | <target> |
    Then the link to "https://example.com/" has target "<expected>"

    Examples:
      | target | expected |
      | blank  | _blank   |
      | self   | _self    |
      | parent | _parent  |
      | top    | _top     |

  Scenario: external-link-target=none leaves the target unset
    Given the viewer is loaded with:
      | externalLinkTarget | none |
    Then the link to "https://example.com/" has no target

  Scenario: Rotation turns the pages and ignores invalid angles
    Given the viewer is loaded
    Then the first page is portrait
    When I set rotation to 90
    Then the first page becomes landscape
    And the canvas of page 1 is landscape
    When I set rotation to 45
    And the viewer settles
    Then the console logged "Invalid pages rotation angle."
    And the first page is landscape

  Scenario: show-borders toggles the page borders
    Given the viewer is loaded
    Then the page borders are hidden
    When the viewer is loaded with:
      | showBorders | true |
    Then the page borders are shown

  Scenario: Find highlights every match through the find controller
    Given the viewer is loaded
    When I search for "needle"
    Then the find controller counts 3 matches
    And page 1 has 2 highlights
    And 1 highlight is selected
    When I search for "needle" again
    Then match 2 on page 1 is selected
