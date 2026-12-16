# License and distribution of Solace Message Utility

The license text in the project's `LICENSE` file is what counts. This page is a summary for learning and is not legal advice. Questions about a customer's own plans, such as building the tool into another product, belong with a legal team.

## The license

- Solace Message Utility is licensed under the GNU General Public License, version 3, dated 29 June 2007. It is usually written GPLv3.
- The GPL is a free software license. "Free" refers to freedom, not to price.
- The GPL is a copyleft license. Anyone who passes the software on must pass on the same rights.
- The tool has no license key and no activation step.

## What the GPLv3 allows

- Anyone may run the program, for any purpose, including in a business. The license gives unlimited permission to run the unmodified program.
- Anyone may read the source code and change it.
- Anyone may pass on copies, changed or unchanged, under the terms of the license.
- Anyone may charge a price for copies, and may offer support or warranty for a fee.
- A company may change the tool and use its own version internally without publishing the changes.
- A person does not have to accept the license just to receive or run a copy. Changing the program or passing it on means accepting the license.

## What the GPLv3 asks of someone who passes copies on

The license calls passing copies to others "conveying". Copies a company makes for its own use are not conveyed. Copies given to a customer, a partner or another company are.

Someone who conveys the program must:

- give every recipient a copy of the license;
- keep the copyright, license and no-warranty notices in place;
- make the complete source code available to the recipients;
- mark a changed version as changed, with a date;
- license the whole changed work under the GPLv3.

Someone who conveys the program must not:

- add restrictions on the rights the license gives;
- ask a license fee or a royalty for using those rights;
- make it part of a proprietary program.

## Hosting the tool for other people

- A company that runs the tool for its own staff does not convey it.
- The app is a web page, so a browser that opens it receives a copy of the app's code. The Free Software Foundation, which publishes the GPL, says that a GPL program sent to the visitors of a website, such as JavaScript, is distributed to them, and that its source code must be available to them.
- A company that offers a changed version of the page to people outside the company must therefore make the source code of that version available to them. For an unchanged copy, a clear pointer to the same version of the source code on the project's GitHub page does this.

## Warranty, liability and support

- The program comes without any warranty. The license says it is provided "as is".
- The copyright holders are not liable for damages from using the program, unless the law requires it or they agreed to it in writing.
- The license promises no support, no updates and no fixes.

## Patents

Each contributor gives every user a royalty-free license to the contributor's patents that the contribution needs. Someone who uses the rights of the license may not start a lawsuit claiming that using the program infringes a patent.

## Breaking the license

- Someone who breaks the license loses the rights it gives.
- The rights come back for good if it is the first notice of a violation from that copyright holder and the violation is fixed within 30 days of the notice.
- People who received copies from the violator keep their own rights.

## Statements that are wrong

- "GPL software may not be used in a business." Business use is allowed.
- "Every internal change must be published." Only people who receive a copy are entitled to the source code.
- "Nobody may charge money for GPL software." Charging for copies, support or warranty is allowed. Charging a license fee for the rights in the license is not.
- "A company can change the tool and sell it as closed source." A changed version that is passed on must be under the GPLv3, with its source code.
- "The license includes support." It includes none.

## Other software in the container image

The GPLv3 covers Solace Message Utility itself. The container image also holds software from others, each under its own license:

- the Solace JavaScript API (`solclient.js`), under Solace's own license agreement;
- JSZip, under the MIT license;
- the Go standard library, under the BSD 3-Clause license;
- the Go library `gopkg.in/yaml.v3`, under the MIT and Apache 2.0 licenses;
- the Go library `rsc.io/qr`, under the BSD 3-Clause license;
- the list of standard root certificates, under the Mozilla Public License 2.0.

The license texts are in the image, in the folder `/SolaceMsgUtility/licenses/`.

## Where customers get the tool

- The source code and all releases are on GitHub at github.com/SolaceLabs/solace-msg-utility.
- The hosted page at https://solacelabs.github.io/solace-msg-utility/ always runs the newest release.
- The container image is `ghcr.io/solacelabs/solace-msg-utility`. The same image serves Gateway and Provisioned mode.
- In production a customer should use the tag of a full version, such as `4.0.0`, and not `latest`.

## What a GitHub Release contains

- `index.html`: the standard app with every page.
- `min.html`: only Connections, Queue Browser and About.
- `no-payload.html`: the standard app without any view or download of message bodies.
- `no-queue-copy.html`: the standard app without Queue Copy.
- `demo.html`: the offline demo of Standalone and Gateway mode.
- `provisioned-demo.html`: the offline demo of Provisioned mode.
- `compose.gateway.yaml` and `compose.provisioned.yaml`: ready-made container setups for the two gateway modes.
- `SHA256SUMS.txt`: checksums, to verify that the downloaded files are unchanged.

The two JavaScript libraries `solclient.js` and `jszip.min.js` are not attached to a Release. A customer who hosts the page takes them from the project's `dist` branch. The container image already includes both.

The app with the Provisioned sign-in and the administration console are not downloads. They exist only in the container image.
