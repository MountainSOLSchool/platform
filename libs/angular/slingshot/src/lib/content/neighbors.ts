import type { Neighbor } from '../model';

export const KIND_NAMES: Record<Neighbor['kind'], string> = {
    ours: 'We did this',
    working: 'Working on it',
    talking: 'Talking about it',
    teens: 'Students took it on',
};

const OUR_STUDENTS = 'Mountain SOL and Morgantown Learning Academy students';

/**
 * Why each topic is on the list. The first one shows on the topic's card.
 * Read the source before adding someone, and never link to a page that names
 * a student. No `year` means the page has no date.
 */
const NEIGHBORS: Record<string, Neighbor[]> = {
    bank: [
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Planted more than 100 young trees with volunteers in Marilla Park, where the creek bank was washing away.',
            source: {
                name: 'Friends of Deckers Creek',
                url: 'https://deckerscreek.org/remediation/streambank-stabilization/',
            },
        },
        {
            kind: 'working',
            who: 'Friends of the Cheat',
            place: 'Preston and Tucker counties, WV',
            does: 'Offered free native trees to people whose land runs along the Cheat River and its streams.',
            year: 2023,
            source: {
                name: 'West Virginia Highlands Conservancy',
                url: 'https://www.wvhighlands.org/?p=6984',
            },
        },
    ],
    hellbender: [
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Got money to test the creek for tiny traces of hellbenders. None live there now, and the tests would show if they came back.',
            year: 2024,
            source: {
                name: 'State of the Creek report',
                url: 'https://deckerscreek.org/wp-content/uploads/2025/01/2023-4-State-of-the-Creek-Report-2.pdf',
            },
        },
        {
            kind: 'working',
            who: 'Oglebay Good Zoo',
            place: 'Wheeling, WV',
            does: 'Raises hellbenders for about four years, then puts them back in West Virginia streams.',
            year: 2025,
            source: {
                name: 'Williams, a company that helps pay for it',
                url: 'https://www.williams.com/2025/09/30/saving-species-zoo-bringing-wildlife-back-to-nature-with-williams-help/',
            },
        },
    ],
    orange: [
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Built a place on Dillan Creek that uses limestone and a wetland to clean old mine water.',
            year: 2023,
            source: {
                name: 'State of the Creek report',
                url: 'https://deckerscreek.org/wp-content/uploads/2025/01/2023-4-State-of-the-Creek-Report-2.pdf',
            },
        },
        {
            kind: 'teens',
            who: 'Huff Consolidated Elementary and Middle School',
            place: 'Wyoming County, WV',
            does: 'Built a $300 filter for polluted mine water. They placed in the top three of a national contest.',
            year: 2026,
            source: {
                name: 'WV MetroNews',
                url: 'https://wvmetronews.com/2026/04/15/superintendent-applauds-huff-team-after-110k-stem-win/',
            },
        },
        {
            kind: 'working',
            who: 'State environmental workers at Richard Mine',
            place: 'Monongalia County, WV',
            does: 'Run a plant that takes acid and metals out of old mine water before it reaches Deckers Creek.',
            year: 2026,
            source: {
                name: 'My Buckhannon',
                url: 'https://www.mybuckhannon.com/?p=180161',
            },
        },
    ],
    firefly: [
        {
            kind: 'working',
            who: 'A graduate student in insect science at WVU',
            place: 'Morgantown, WV',
            does: 'Explains to firefly watchers how flashlights, headlights and phones can break up the signals fireflies send.',
            year: 2025,
            source: {
                name: 'West Virginia Explorer',
                url: 'https://wvexplorer.com/2025/10/26/fireflies-west-virginia-university/',
            },
        },
        {
            kind: 'working',
            who: 'Watoga State Park staff and volunteers',
            place: 'Pocahontas County, WV',
            does: 'Changed the park’s lights to keep the night dark, and ask visitors not to use lights near the fireflies.',
            year: 2024,
            source: {
                name: 'National Geographic',
                url: 'https://www.nationalgeographic.com/animals/article/west-virginia-watoga-state-park-synchronous-fireflies',
            },
        },
    ],
    lawn: [
        {
            kind: 'working',
            who: 'Pollinator volunteers and Monongalia County Beekeepers',
            place: 'Westover, WV',
            does: 'Take care of flower beds for bees and butterflies at two spots in town.',
            year: 2024,
            source: {
                name: 'Bee City USA',
                url: 'https://beecityusa.org/wp-content/uploads/2025/08/2025_Bee_City_USA_Westover_WV.pdf',
            },
        },
        {
            kind: 'working',
            who: 'West Virginia University',
            place: 'Morgantown, WV',
            does: 'Planted native gardens on campus and was named a Bee Campus for it.',
            year: 2024,
            source: {
                name: 'Blue Ridge Country',
                url: 'https://blueridgecountry.com/?p=33083',
            },
        },
    ],
    hemlock: [
        {
            kind: 'working',
            who: 'Hemlock Guardians and Trout Unlimited volunteers',
            place: 'Fayette County, PA',
            does: 'Treated about 200 hemlocks along a mile of Dunbar Creek to protect them from the insect.',
            year: 2024,
            source: {
                name: 'Herald-Standard',
                url: 'https://www.heraldstandard.com/sports/outdoors/2024/jul/07/hemlock-guardians-volunteers-public-agencies-work-to-save-the-eastern-hemlock-4/',
            },
        },
        {
            kind: 'working',
            who: 'West Virginia Department of Agriculture',
            place: 'Six places on state land, WV',
            does: 'Treated 1,907 hemlocks in one year.',
            year: 2023,
            source: {
                name: 'Forest Health Highlights',
                url: 'https://agriculture.wv.gov/forest-health-highlights',
            },
        },
    ],
    mayfly: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Tested the water in West Run and Lemon Creek, and learned what the bugs in a creek say about it.',
            year: 2017,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/science-and-stewardship/',
            },
        },
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Has checked the water and creek life at 13 spots since 2002 to see if the creek is healing.',
            year: 2024,
            source: {
                name: 'State of the Creek report',
                url: 'https://deckerscreek.org/wp-content/uploads/2025/01/2023-4-State-of-the-Creek-Report-2.pdf',
            },
        },
        {
            kind: 'working',
            who: 'West Virginia Save Our Streams',
            place: 'All over WV',
            does: 'Trains volunteers to count the small bugs on a creek bottom and score how healthy the creek is.',
            source: {
                name: 'West Virginia Department of Environmental Protection',
                url: 'https://dep.wv.gov/get-involved/sos',
            },
        },
    ],
    bats: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Learned about bats from a specialist, then searched the woods for a good place to hang a bat box.',
            year: 2017,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/mountain-sol-tuesday-bats/',
            },
        },
        {
            kind: 'working',
            who: 'State wildlife biologists',
            place: 'Pendleton County and other parts of WV',
            does: 'Go into 11 caves every year to count the bats.',
            year: 2026,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/energy-environment/bats-save-farmers-billions-of-dollars-but-theyre-in-danger/',
            },
        },
        {
            kind: 'working',
            who: 'Forest and wildlife scientists',
            place: 'Monongahela National Forest, WV',
            does: 'Mapped the parts of the forest that tricolored bats use most, so those places can be looked after.',
            year: 2026,
            source: {
                name: 'US Forest Service',
                url: 'https://research.fs.usda.gov/treesearch/81215',
            },
        },
    ],
    ramps: [
        {
            kind: 'working',
            who: 'WVU Appalachian Hardwood Center',
            place: 'Near Morgantown, WV',
            does: 'Planted young ramps under maple trees to see if growing them could take pressure off wild patches.',
            year: 2024,
            source: {
                name: 'Sustainable Agriculture Research and Education',
                url: 'https://projects.sare.org/project-reports/one21-383/',
            },
        },
        {
            kind: 'working',
            who: 'Monongahela National Forest',
            place: 'Eastern WV',
            does: 'Does not let anyone dig ramps there to sell, and asks people to take only one-fifth of a clump.',
            year: 2023,
            source: {
                name: 'West Virginia Explorer',
                url: 'https://wvexplorer.com/2023/02/15/commercial-harvest-of-ramps-prohibited-monongahela-national-forest',
            },
        },
    ],
    crossing: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Turned a wet corner of campus into a home for frogs and salamanders.',
            year: 2017,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/science-and-stewardship/',
            },
        },
        {
            kind: 'working',
            who: 'Vernal pool volunteers',
            place: 'All over WV',
            does: 'Learn from the state how to find spring pools in the woods and write down the salamander and frog eggs they see.',
            source: {
                name: 'West Virginia Department of Environmental Protection',
                url: 'https://dep.wv.gov/get-involved/wetlands/vernal-pool-monitoring',
            },
        },
    ],
    bottle: [
        {
            kind: 'working',
            who: 'Mon River Sweep',
            place: 'Morgantown, WV',
            does: 'More than 70 volunteers pulled over 6,600 pounds of trash from the Monongahela River and its banks in one day.',
            year: 2025,
            source: {
                name: 'LOOTPRESS',
                url: 'https://www.lootpress.com/2025-mon-river-sweep-collects-over-3-tons-of-trash/',
            },
        },
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Have taken over 66,000 pounds of trash out of the Deckers Creek area since 1995.',
            source: {
                name: 'Friends of Deckers Creek',
                url: 'https://deckerscreek.org/cleanups/',
            },
        },
    ],
    salt: [
        {
            kind: 'working',
            who: 'Two scientists who study Town Run',
            place: 'Shepherdstown, WV',
            does: 'Tested a small stream for road salt during a big snowstorm. They did not find a big jump, which is why you test.',
            year: 2026,
            source: {
                name: 'West Virginia Academy of Science',
                url: 'https://pwvas.org/index.php/pwvas/article/view/1352',
            },
        },
        {
            kind: 'working',
            who: 'Three Rivers Waterkeeper and Stroud Water Research Center',
            place: 'Near Pittsburgh, PA',
            does: 'Tested streams for road salt. Some had more than the limit for drinking water.',
            year: 2025,
            source: {
                name: 'Mon Valley Independent',
                url: 'https://www.monvalleyindependent.com/2025/12/23/study-of-water-contamination-from-road-salt-flags-problems/',
            },
        },
    ],
    drain: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Came up with ways to fix a soggy part of campus, then built the best ones with help from a WVU stormwater expert.',
            year: 2017,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/science-and-stewardship/',
            },
        },
        {
            kind: 'working',
            who: 'Morgantown Utility Board',
            place: 'Morgantown, WV',
            does: 'Reshaped Popenoe Run and planted 206 native trees, so the stream can carry more water in a storm.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/articles/mub-completes-popenoe-run-project-023300937.html',
            },
        },
        {
            kind: 'teens',
            who: '8th graders at Mountain Ridge Middle School',
            place: 'Berkeley County, WV',
            does: '125 students planted a rain garden so rain soaks into the ground before it reaches a storm drain.',
            year: 2018,
            source: {
                name: 'Cacapon Institute',
                url: 'https://www.cacaponinstitute.org/projects/mountain_ridge/',
            },
        },
    ],
    meds: [
        {
            kind: 'working',
            who: 'Fish scientists at WVU',
            place: 'Morgantown, WV',
            does: 'Found heart medicine in West Virginia streams and fish. Most of it came through sewage plants, which are not built to take it out.',
            year: 2024,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/energy-environment/heart-medications-detected-in-w-va-waterways-fish-populations/',
            },
        },
        {
            kind: 'working',
            who: 'Drug Take Back Day',
            place: 'Morgantown, WV',
            does: 'Pharmacies and police stations around town took back old medicine so people could get rid of it safely.',
            year: 2025,
            source: {
                name: 'WAJR',
                url: 'https://wajr.com/2025/04/26/morgantown-community-members-collect-unused-prescription-drugs-for-national-drug-take-back-day/',
            },
        },
    ],
    microfiber: [
        {
            kind: 'working',
            who: 'A biology student at WVU',
            place: 'North-central WV',
            does: 'Found tiny plastics in all 55 fish she tested from streams around here. Almost all of it was fibers.',
            year: 2025,
            source: {
                name: 'The Allegheny Front',
                url: 'https://www.alleghenyfront.org/west-virginia-university-microplastic-pollution/',
            },
        },
    ],
    crayfish: [
        {
            kind: 'working',
            who: 'Appalachian Aquatic Conservation Center',
            place: 'West Liberty, WV',
            does: 'Studies West Virginia’s crayfish and raises stream animals that are in danger.',
            year: 2025,
            source: {
                name: 'WCHS-TV',
                url: 'https://wchstv.com/community/wild-appalachia/wild-appalachia-appalachian-aquatic-conservation-center',
            },
        },
        {
            kind: 'teens',
            who: 'An agriculture class at Ridgeview High School',
            place: 'Southwest Virginia',
            does: 'Helped scientists put 77 rare crayfish, raised in West Virginia, into a river.',
            year: 2024,
            source: {
                name: 'US Fish & Wildlife Service',
                url: 'https://www.fws.gov/story/2024-05/threatened-species-gets-head-start-hatchery',
            },
        },
    ],
    dogs: [
        {
            kind: 'working',
            who: 'BOPARC, the city parks board',
            place: 'Morgantown, WV',
            does: 'Puts dog waste stations in parks and on the rail trail, and lets people pay to sponsor one.',
            source: {
                name: 'BOPARC',
                url: 'https://www.boparc.org/dog-parks.html',
            },
        },
        {
            kind: 'working',
            who: 'Friends of Deckers Creek',
            place: 'Morgantown, WV',
            does: 'Tests creek water for E. coli, a sign that poop or sewage got in.',
            source: {
                name: 'Friends of Deckers Creek',
                url: 'https://deckerscreek.org/bacteriological-monitoring/',
            },
        },
    ],
    lunch: [
        {
            kind: 'working',
            who: 'Marshall University’s compost site',
            place: 'Huntington, WV',
            does: 'Turns food scraps from campus into compost that people can buy.',
            source: {
                name: 'Marshall University',
                url: 'https://www.marshall.edu/sustainability/composting/',
            },
        },
        {
            kind: 'working',
            who: 'The state’s school food office',
            place: 'All over WV',
            does: 'Says every county must plan for share tables, where students leave food they did not open for someone else.',
            source: {
                name: 'West Virginia Department of Education',
                url: 'https://wvde.us/child-nutrition/feed-to-achieve/',
            },
        },
    ],
    shirt: [
        {
            kind: 'working',
            who: 'Old School, a secondhand shop',
            place: 'Morgantown, WV',
            does: 'Two college students opened a shop on High Street that cleans and sells used clothes and sneakers.',
            year: 2025,
            source: {
                name: 'The Inter-Mountain',
                url: 'https://www.theintermountain.com/news/local-news/2025/09/students-breathe-life-into-thrifted-threads',
            },
        },
        {
            kind: 'teens',
            who: 'Friends of the Earth Club, Wyoming East High School',
            place: 'Wyoming County, WV',
            does: 'Made tote bags from old T-shirts and used plastic bags.',
            year: 2021,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/education/southern-w-va-high-school-students-recognized-for-work-to-improve-the-environment/',
            },
        },
    ],
    phones: [
        {
            kind: 'teens',
            who: 'Midtown Leos, the junior Lions Club',
            place: 'Fairmont, WV',
            does: 'Helped take apart the old electronics people dropped off to be recycled.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/fairmont-lions-help-recycle-electronics-004110738.html',
            },
        },
        {
            kind: 'working',
            who: 'Monongalia County Solid Waste Authority',
            place: 'Granville, WV',
            does: 'Holds a drop-off day each spring for old electronics.',
            year: 2025,
            source: {
                name: 'WAJR',
                url: 'https://wajr.com/2025/04/26/mon-county-solid-waste-authority-to-host-2025-spring-e-cycling-event-at-university-town-center',
            },
        },
        {
            kind: 'talking',
            who: 'Tucker County’s landfill board',
            place: 'Parsons, WV',
            does: 'Talked about lithium batteries after a small fire at the landfill. They think a battery started it, but they are not sure.',
            year: 2024,
            source: {
                name: 'The Parsons Advocate',
                url: 'https://wvpress.org/breaking-news/landfill-fire-sparks-battery-discussion/',
            },
        },
    ],
    bags: [
        {
            kind: 'teens',
            who: 'East Fairmont High School',
            place: 'Fairmont, WV',
            does: 'Teamed up with Mon Power to try to collect 1,000 pounds of plastic bags and wrap.',
            year: 2023,
            source: {
                name: 'PR Newswire',
                url: 'https://prnewswire.com/news-releases/fairmont-community-teams-up-to-collect-plastic-waste-and-promote-sustainability-301999414.html',
            },
        },
        {
            kind: 'teens',
            who: 'Brooke Middle School',
            place: 'Wellsburg, WV',
            does: 'Collected more than 1,000 pounds of stretchy plastic and got a bench made from recycled plastic.',
            year: 2025,
            source: {
                name: 'Weirton Daily Times',
                url: 'https://www.weirtondailytimes.com/news/local-news/2025/09/brooke-students-accepted-challenge-to-recycle/',
            },
        },
    ],
    paper: [
        {
            kind: 'teens',
            who: 'Youth clubs in the state’s environmental program',
            place: 'All over WV',
            does: 'Recycled about 80,000 pounds of paper and 62,000 pounds of plastic in one year.',
            year: 2024,
            source: {
                name: 'West Virginia Press Association',
                url: 'https://wvpress.org/wvpa-sharing/wvdep-honors-youth-environmental-groups-from-around-the-state/',
            },
        },
        {
            kind: 'teens',
            who: 'Friends of the Earth Club, Wyoming East High School',
            place: 'Wyoming County, WV',
            does: 'Collected and sorted recycling at school, and ran contests to get more people to join in.',
            year: 2022,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/energy-environment/southern-w-va-hs-students-shine-in-national-spotlight-for-environmental-work/',
            },
        },
    ],
    repair: [
        {
            kind: 'working',
            who: 'Scotts Run Resonance Project',
            place: 'Near Morgantown, WV',
            does: 'Holds a free Repair Café four times a year, where volunteers fix lamps, clothes and other broken things.',
            year: 2026,
            source: {
                name: 'Morgantown Magazine',
                url: 'https://morgantownmag.com/mend-and-munch/',
            },
        },
        {
            kind: 'working',
            who: 'City of Morgantown Tool Outreach',
            place: 'Morgantown, WV',
            does: 'Lends tools to people in the city for a week at a time.',
            source: {
                name: 'City of Morgantown',
                url: 'https://morgantownwv.gov/720/Morgantown-Tool-Outreach-MOTO',
            },
        },
    ],
    spruce: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Found their own way to the top of Spruce Knob and learned what logging did to the spruce forest.',
            year: 2024,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/inschool-programs-at-mla-ss2024/',
            },
        },
        {
            kind: 'working',
            who: 'The Nature Conservancy’s volunteers',
            place: 'Garrett County, MD',
            does: 'Planted about 5,000 red spruce trees in April.',
            year: 2026,
            source: {
                name: 'The Nature Conservancy',
                url: 'https://www.nature.org/en-us/newsroom/red-spruce-30-year-anniversary/',
            },
        },
        {
            kind: 'working',
            who: 'Virginia Tech and West Virginia foresters',
            place: 'Seven mountain counties, WV',
            does: 'Are spending four years planting red spruce and fixing mountain streams.',
            year: 2025,
            source: {
                name: 'Virginia Tech News',
                url: 'https://news.vt.edu/content/news_vt_edu/en/articles/2025/08/cnre-research-red-spruce.html',
            },
        },
    ],
    flood: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Carried water up a hill, poured it out, watched where it went and came up with ways to slow it down.',
            year: 2022,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/in-school-mtn-sol-at-mla-sept-15-and-22/',
            },
        },
        {
            kind: 'teens',
            who: 'Westside High School’s basketball team',
            place: 'Wyoming County, WV',
            does: 'Shoveled mud out of people’s homes and brought them meals after a flood.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/westside-high-school-goes-above-001503986.html',
            },
        },
        {
            kind: 'talking',
            who: 'State lawmakers and a flood group',
            place: 'Lewis and Upshur counties, WV',
            does: 'Debated how much the state should spend to prevent floods, after people died in July.',
            year: 2026,
            source: {
                name: 'WTOP News',
                url: 'https://wtop.com/national/2026/07/deadly-flooding-in-west-virginia-finds-prevention-plans-unaddressed/',
            },
        },
        {
            kind: 'working',
            who: 'Morgantown Utility Board',
            place: 'Morgantown, WV',
            does: 'Rebuilt part of Popenoe Run after storms flooded the area in 2021.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/articles/mub-completes-popenoe-run-project-023300937.html',
            },
        },
    ],
    maple: [
        {
            kind: 'talking',
            who: 'Gray Farms, a maple syrup maker',
            place: 'Barbour County, WV',
            does: 'Made syrup faster in a colder winter, and hoped the cold would last.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/colder-winter-brings-hope-wv-005540833.html',
            },
        },
        {
            kind: 'talking',
            who: 'Two maple experts',
            place: 'WV',
            does: 'Explained how a warm February in 2023 ended the season early for many syrup makers.',
            year: 2023,
            source: {
                name: 'Future Generations University',
                url: 'https://blog.future.edu/2023/06/28/wv-maple-under-high-pressure/',
            },
        },
    ],
    solar: [
        {
            kind: 'working',
            who: 'Brandonville Solar',
            place: 'Preston County, WV',
            does: 'Asked the state to let it build a solar field on about 1,150 acres.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/articles/psc-smooths-way-brandonville-solar-023300088.html',
            },
        },
        {
            kind: 'working',
            who: 'Mon Power',
            place: 'Monongalia County, WV',
            does: 'Runs a solar field at Fort Martin, near the Pennsylvania line.',
            year: 2024,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/energy-environment/states-largest-solar-facility-powers-up-in-monongalia-county/',
            },
        },
    ],
    bog: [
        {
            kind: 'working',
            who: 'The Nature Conservancy at Cranesville Swamp',
            place: 'Preston County, WV',
            does: 'Takes care of a mountain bog that you can visit on a boardwalk.',
            source: {
                name: 'The Nature Conservancy',
                url: 'https://www.nature.org/en-us/get-involved/how-to-help/places-we-protect/cranesville-swamp-preserve/',
            },
        },
        {
            kind: 'working',
            who: 'Canaan Valley National Wildlife Refuge',
            place: 'Tucker County, WV',
            does: 'Started fixing peat bogs so new peat can form there.',
            year: 2025,
            source: {
                name: 'WBOY',
                url: 'https://www.yahoo.com/news/canaan-valley-wildlife-refuge-begins-004148383.html',
            },
        },
    ],
    drafts: [
        {
            kind: 'working',
            who: 'North Central West Virginia Community Action',
            place: 'Fairmont, WV',
            does: 'Fixes homes in Monongalia and nearby counties so they waste less energy.',
            year: 2025,
            source: {
                name: 'West Virginia’s weatherization plan',
                url: 'https://nascsp.org/wp-content/uploads/2025/12/PY25_WAP-State-Plan_West-Virginia.pdf',
            },
        },
        {
            kind: 'working',
            who: 'Greenbrier County Schools',
            place: 'Greenbrier County, WV',
            does: 'Planned to save energy at every school, with new windows for Greenbrier East High School.',
            year: 2024,
            source: {
                name: 'CMTA, the company doing the work',
                url: 'https://www.cmta.com/news/greenbrier-schools-espc',
            },
        },
    ],
    menu: [
        {
            kind: 'teens',
            who: 'Preston High School’s meat processing class',
            place: 'Kingwood, WV',
            does: 'Learns to turn animals from local farms into food, and sells the meat at school.',
            year: 2026,
            source: {
                name: 'West Virginia Public Broadcasting',
                url: 'https://wvpublic.org/story/education/preston-county-high-schoolers-run-states-only-student-slaughterhouse/',
            },
        },
        {
            kind: 'working',
            who: 'WVU soil scientists and 15 farms',
            place: 'All over WV',
            does: 'Planted 30 kinds of pasture plants to see which ones store more carbon in the soil.',
            year: 2022,
            source: {
                name: 'EurekAlert!',
                url: 'https://www.eurekalert.org/news-releases/973393',
            },
        },
    ],
    bus: [
        {
            kind: 'talking',
            who: 'Monongalia County Schools',
            place: 'Morgantown, WV',
            does: 'Parked all of its electric buses after federal inspectors found problems with them.',
            year: 2026,
            source: {
                name: 'WV MetroNews',
                url: 'https://wvmetronews.com/2026/04/13/federal-officials-park-greenpower-motor-school-buses-in-monongalia-county/',
            },
        },
        {
            kind: 'working',
            who: 'The county’s school bus garage',
            place: 'Monongalia County, WV',
            does: 'Added three electric buses and a place to charge them the year before.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/electric-mon-schools-adds-battery-033400901.html',
            },
        },
    ],
    smoke: [
        {
            kind: 'working',
            who: 'Monongalia County Health Department',
            place: 'Morgantown, WV',
            does: 'Told camps to keep kids inside and asked outdoor pools to close on a smoky day in July.',
            year: 2026,
            source: {
                name: 'WAJR',
                url: 'https://wajr.com/2026/07/17/local-health-officials-issue-health-recommendations-due-to-wildfire-smoke/',
            },
        },
        {
            kind: 'talking',
            who: 'Krepps, Marilla and other pools',
            place: 'Morgantown and nearby counties, WV',
            does: 'Closed for the day because of the smoke.',
            year: 2026,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/weather-news/articles/list-pools-close-across-north-160424562.html',
            },
        },
    ],
    burn: [
        {
            kind: 'working',
            who: 'A fire lieutenant',
            place: 'Bridgeport, WV',
            does: 'Asked people not to burn boxes and wrapping paper after the holidays, and to recycle the cardboard.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/articles/officials-warn-against-burning-christmas-223713350.html',
            },
        },
        {
            kind: 'working',
            who: 'The state’s air quality office',
            place: 'All over WV',
            does: 'Looks into complaints about burning trash, which is against the law even in a barrel.',
            source: {
                name: 'West Virginia Department of Environmental Protection',
                url: 'https://dep.wv.gov/daq/compliance-enforcement/open-burning',
            },
        },
    ],
    monitor: [
        {
            kind: 'working',
            who: 'West Virginia Citizen Action Group',
            place: 'All over WV',
            does: 'Gives free air sensors to homes, schools and businesses that will host one. Anyone can see the numbers.',
            year: 2025,
            source: {
                name: 'West Virginia Citizen Action Group',
                url: 'https://wvcag.org/democratizing-access-to-community-air-monitoring/',
            },
        },
        {
            kind: 'working',
            who: 'Protect PT and the Environmental Health Project',
            place: 'Monessen, PA',
            does: 'Put air monitors at six homes near a coke plant and a landfill, then shared what they found with neighbors.',
            year: 2026,
            source: {
                name: 'Mon Valley Independent',
                url: 'https://www.monvalleyindependent.com/2026/06/24/air-monitoring-project-reveals-concerns/',
            },
        },
    ],
    classroom: [
        {
            kind: 'talking',
            who: 'Parents at East Fairmont High School',
            place: 'Fairmont, WV',
            does: 'Asked the school board why they were not told about mold found in three rooms.',
            year: 2025,
            source: {
                name: 'Times West Virginian',
                url: 'https://www.timeswv.com/news/local_news/mold-found-at-east-fairmont-high-causes-frustration-throughout-marion-county-schools/article_c5b72354-256b-4d53-a60c-2dde69d27f94.html',
            },
        },
        {
            kind: 'talking',
            who: 'Parents at Simpson Elementary',
            place: 'Bridgeport, WV',
            does: 'Were worried about the air, so the county tested it. The test found no black mold.',
            year: 2025,
            source: {
                name: 'Yahoo News',
                url: 'https://www.yahoo.com/news/harrison-county-official-addresses-concerns-234319744.html',
            },
        },
    ],
    monarch: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Built a butterfly garden, raised butterflies in every classroom and talked with a school in Mexico about them.',
            source: {
                name: 'Project Learning Tree',
                url: 'https://www.plt.org/story/student-projects-improve-environment/',
            },
        },
    ],
    trout: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Raised brook trout from eggs in the classroom and let them go in Deckers Creek.',
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/inschool-programs-at-mla/',
            },
        },
    ],
    bare: [
        {
            kind: 'ours',
            who: OUR_STUDENTS,
            place: 'Morgantown, WV',
            does: 'Found flowers and a locust tree coming up on a bare spot they call the Moon, after people stayed off it.',
            year: 2022,
            source: {
                name: 'Mountain SOL',
                url: 'https://www.mountainsol.org/in-school-mtn-sol-at-mla-oct-13-and-20/',
            },
        },
    ],
};

export function neighborsOf(ideaId: string): Neighbor[] {
    return NEIGHBORS[ideaId] ?? [];
}
